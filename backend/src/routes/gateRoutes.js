import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation } from '../models/Allocation.js';
import { getNextSequence } from '../models/Finance.js';
import { GateEvent, QRVerificationToken, StudentIDCard } from '../models/Gate.js';
import { LeaveApplication } from '../models/Operations.js';
import { Bed, Building, Floor, Room } from '../models/Structure.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { buildCsv, sha256 } from '../utils/security.js';
import { gateMovementSchema, gateVerifySchema } from '../validators/schemas.js';

export const gateRouter = express.Router();
gateRouter.use(authenticate);

function todayYmdIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * 10-point server-side QR & Student Gate Eligibility Verification.
 * Scoped strictly to req.user.hostelId. Never exposes passwords, phone numbers, addresses, or Aadhaar.
 */
async function evaluateGateVerification({ qrToken, studentId, hostelId, intendedDirection = null }) {
  let tokenDoc = null;
  let card = null;
  let student = null;

  if (qrToken !== undefined && qrToken !== null) {
    const cleanToken = String(qrToken).trim();
    if (!cleanToken) {
      return { granted: false, reason: 'Invalid QR', student: null, card: null };
    }
    tokenDoc = await QRVerificationToken.findOne({
      tokenHash: sha256(cleanToken),
      hostelId,
    }).lean();
    if (!tokenDoc) {
      return { granted: false, reason: 'Invalid QR', student: null, card: null };
    }
    card = await StudentIDCard.findOne({ _id: tokenDoc.cardId, hostelId }).lean();
    student = await Student.findOne({ _id: tokenDoc.studentId, hostelId }).lean();

    if (!card) {
      return { granted: false, reason: 'Invalid QR', student, card: null };
    }
    if (card.status === 'Blocked') {
      return { granted: false, reason: 'Blocked ID Card', student, card };
    }
    if (tokenDoc.status !== 'Active' || ['Lost', 'Replaced'].includes(card.status)) {
      return { granted: false, reason: 'Invalid QR', student, card };
    }
  } else if (studentId) {
    student = await Student.findOne({ _id: studentId, hostelId }).lean();
    if (!student) {
      return { granted: false, reason: 'Inactive Student', student: null, card: null };
    }
    card = await StudentIDCard.findOne({ studentId: student._id, hostelId }).sort({ createdAt: -1 }).lean();
    if (!card) {
      return { granted: false, reason: 'Invalid QR', student, card: null };
    }
    if (card.status === 'Blocked') {
      return { granted: false, reason: 'Blocked ID Card', student, card };
    }
    if (card.status !== 'Active') {
      return { granted: false, reason: 'Invalid QR', student, card };
    }
  } else {
    return { granted: false, reason: 'Invalid QR', student: null, card: null };
  }

  if (!student) {
    return { granted: false, reason: 'Invalid QR', student: null, card };
  }

  const todayStr = todayYmdIST();
  if (card.status === 'Expired' || (card.expiryDate && card.expiryDate < todayStr)) {
    return { granted: false, reason: 'Expired ID Card', student, card };
  }

  if (student.status === 'Checked Out') {
    return { granted: false, reason: 'Student Checked Out', student, card };
  }
  if (student.status !== 'Active') {
    return { granted: false, reason: 'Inactive Student', student, card };
  }

  const alloc = await Allocation.findOne({ studentId: student._id, hostelId, status: 'Active' }).lean();
  if (!alloc) {
    const prevCheckout = await Allocation.findOne({
      studentId: student._id,
      hostelId,
      status: 'Checked Out',
    }).lean();
    return {
      granted: false,
      reason: prevCheckout ? 'Student Checked Out' : 'No Active Room Allocation',
      student,
      card,
    };
  }

  const currentState = student.currentGateState || 'INSIDE';
  if (intendedDirection === 'ENTRY' && currentState === 'INSIDE') {
    return { granted: false, reason: 'Invalid Gate Movement', student, card };
  }
  if (intendedDirection === 'EXIT' && currentState === 'OUTSIDE') {
    return { granted: false, reason: 'Invalid Gate Movement', student, card };
  }

  const [room, bed] = await Promise.all([
    Room.findById(alloc.roomId).lean(),
    Bed.findById(alloc.bedId).lean(),
  ]);
  const [building, floor] = await Promise.all([
    room ? Building.findById(room.buildingId).lean() : null,
    room ? Floor.findById(room.floorId).lean() : null,
  ]);

  return {
    granted: true,
    reason: null,
    student,
    card,
    safeSummary: {
      studentId: student._id,
      cardId: card._id,
      name: student.name,
      photoUrl: card.photoUrl || student.photoUrl || '',
      hostelUniqueId: card.hostelUniqueId,
      cardNumber: card.cardNumber,
      admissionNo: student.admissionNo,
      classCourse: student.classCourse,
      roomCode: room?.code || '—',
      bedCode: bed?.code || '—',
      buildingName: building?.name || '—',
      floorName: floor?.name || '—',
      currentGateState: currentState,
      allowedNextAction: currentState === 'INSIDE' ? 'EXIT' : 'ENTRY',
      verifiedAt: new Date().toISOString(),
    },
  };
}

async function logGateEvent({
  hostelId,
  studentId = null,
  cardId = null,
  eventType,
  verificationStatus,
  denialReason = null,
  gateLocation = 'Main Hostel Gate',
  guard,
  isCorrection = false,
  correctionReason = '',
}) {
  const seq = await getNextSequence('gate_event_2026');
  const gateEventId = `GTE-2026-${String(seq).padStart(5, '0')}`;
  return GateEvent.create({
    gateEventId,
    hostelId,
    studentId,
    cardId,
    eventType,
    verificationStatus,
    denialReason,
    gateLocation,
    guardId: guard._id,
    guardName: guard.name,
    isCorrection,
    correctionReason,
  });
}

gateRouter.post(
  '/verify-qr',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const { qrToken, gateLocation, intendedDirection } = gateVerifySchema.parse(req.body || {});
    const result = await evaluateGateVerification({
      qrToken: qrToken ?? '',
      hostelId: req.user.hostelId,
      intendedDirection,
    });

    if (!result.granted) {
      await logGateEvent({
        hostelId: req.user.hostelId,
        studentId: result.student?._id || null,
        cardId: result.card?._id || null,
        eventType: 'SCAN_DENIED',
        verificationStatus: 'DENIED',
        denialReason: result.reason,
        gateLocation: gateLocation || 'Main Hostel Gate',
        guard: req.user,
      });

      return res.status(200).json({
        access: 'ACCESS DENIED',
        granted: false,
        reason: result.reason,
        verifiedAt: new Date().toISOString(),
      });
    }

    return res.json({
      access: 'ACCESS GRANTED',
      granted: true,
      student: result.safeSummary,
    });
  }
);

gateRouter.get(
  '/manual-search',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN', 'WARDEN'),
  async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ results: [] });

    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const query = {
      hostelId: req.user.hostelId,
      $or: [{ name: regex }, { admissionNo: regex }],
    };
    if (req.user.role === 'WARDEN') {
      query.buildingId = { $in: req.user.assignedBuildings || [] };
    }

    const students = await Student.find(query).limit(15).lean();
    const stuIds = students.map((s) => s._id);

    const [cardsById, cardsByUnique, allocations] = await Promise.all([
      StudentIDCard.find({ studentId: { $in: stuIds }, hostelId: req.user.hostelId, status: 'Active' }).lean(),
      StudentIDCard.find({ hostelId: req.user.hostelId, hostelUniqueId: regex }).limit(10).lean(),
      Allocation.find({ studentId: { $in: stuIds }, hostelId: req.user.hostelId, status: 'Active' }).populate('roomId', 'code').lean(),
    ]);

    const extraStuIds = cardsByUnique
      .map((c) => c.studentId)
      .filter((id) => !stuIds.some((s) => String(s) === String(id)));
    const extraStudents = extraStuIds.length
      ? await Student.find({ _id: { $in: extraStuIds }, hostelId: req.user.hostelId }).lean()
      : [];

    const combined = [...students, ...extraStudents];
    const results = combined.map((s) => {
      const card =
        cardsById.find((c) => String(c.studentId) === String(s._id)) ||
        cardsByUnique.find((c) => String(c.studentId) === String(s._id));
      const alloc = allocations.find((a) => String(a.studentId) === String(s._id));
      return {
        studentId: s._id,
        name: s.name,
        admissionNo: s.admissionNo,
        photoUrl: card?.photoUrl || s.photoUrl || '',
        hostelUniqueId: card?.hostelUniqueId || 'No Card',
        cardStatus: card?.status || 'None',
        roomCode: alloc?.roomId?.code || 'Unallocated',
        studentStatus: s.status,
        currentGateState: s.currentGateState || 'INSIDE',
      };
    });

    res.json({ results });
  }
);

async function handleGateMovement({ req, res, direction }) {
  const { qrToken, studentId, gateLocation, isCorrection, correctionReason } = gateMovementSchema.parse(
    req.body || {}
  );

  if (isCorrection && (!correctionReason || String(correctionReason).trim().length < 5)) {
    throw new AppError('Authorized movement correction requires a reason (min 5 chars).', 400);
  }

  const check = await evaluateGateVerification({
    qrToken,
    studentId,
    hostelId: req.user.hostelId,
    intendedDirection: isCorrection ? null : direction,
  });

  if (!check.granted) {
    await logGateEvent({
      hostelId: req.user.hostelId,
      studentId: check.student?._id || null,
      cardId: check.card?._id || null,
      eventType: 'SCAN_DENIED',
      verificationStatus: 'DENIED',
      denialReason: check.reason,
      gateLocation: gateLocation || 'Main Hostel Gate',
      guard: req.user,
    });
    throw new AppError(`ACCESS DENIED: ${check.reason}`, 409, 'GATE_ACCESS_DENIED');
  }

  const expectedPrevState = direction === 'ENTRY' ? 'OUTSIDE' : 'INSIDE';
  const targetNewState = direction === 'ENTRY' ? 'INSIDE' : 'OUTSIDE';

  const filter = { _id: check.student._id, hostelId: req.user.hostelId };
  if (!isCorrection) {
    filter.currentGateState = expectedPrevState;
  }

  const updatedStudent = await Student.findOneAndUpdate(
    filter,
    { $set: { currentGateState: targetNewState } },
    { returnDocument: 'after' }
  );

  if (!updatedStudent) {
    throw new AppError(
      `Invalid Gate Movement: Duplicate ${direction.toLowerCase()} prevented (student is already ${targetNewState}).`,
      409,
      'DUPLICATE_GATE_MOVEMENT'
    );
  }

  const event = await logGateEvent({
    hostelId: req.user.hostelId,
    studentId: check.student._id,
    cardId: check.card._id,
    eventType: direction,
    verificationStatus: 'GRANTED',
    gateLocation: gateLocation || 'Main Hostel Gate',
    guard: req.user,
    isCorrection: Boolean(isCorrection),
    correctionReason: correctionReason || '',
  });

  if (isCorrection) {
    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'GATE_MOVEMENT_CORRECTION',
      module: 'SmartGate',
      recordId: event.gateEventId,
      summary: `Corrected gate ${direction} for ${check.student.name}: ${correctionReason}`,
      ip: req.ip,
    });
  }

  res.status(201).json({
    access: 'ACCESS GRANTED',
    event,
    student: { ...check.safeSummary, currentGateState: targetNewState },
  });
}

gateRouter.post(
  '/entry',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => handleGateMovement({ req, res, direction: 'ENTRY' })
);

gateRouter.post(
  '/exit',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => handleGateMovement({ req, res, direction: 'EXIT' })
);

gateRouter.get(
  '/dashboard',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN', 'WARDEN'),
  async (req, res) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const stuFilter = { hostelId: req.user.hostelId, status: 'Active' };
    if (req.user.role === 'WARDEN') {
      stuFilter.buildingId = { $in: req.user.assignedBuildings || [] };
    }

    const [
      todayEntries,
      todayExits,
      invalidScansToday,
      blockedAttemptsToday,
      insideCount,
      outsideCount,
      lateReturns,
      recentEvents,
    ] = await Promise.all([
      GateEvent.countDocuments({ hostelId: req.user.hostelId, eventType: 'ENTRY', timestamp: { $gte: startOfDay } }),
      GateEvent.countDocuments({ hostelId: req.user.hostelId, eventType: 'EXIT', timestamp: { $gte: startOfDay } }),
      GateEvent.countDocuments({ hostelId: req.user.hostelId, eventType: 'SCAN_DENIED', timestamp: { $gte: startOfDay } }),
      GateEvent.countDocuments({
        hostelId: req.user.hostelId,
        eventType: 'SCAN_DENIED',
        denialReason: 'Blocked ID Card',
        timestamp: { $gte: startOfDay },
      }),
      Student.countDocuments({ ...stuFilter, currentGateState: 'INSIDE' }),
      Student.countDocuments({ ...stuFilter, currentGateState: 'OUTSIDE' }),
      LeaveApplication.find({
        hostelId: req.user.hostelId,
        status: 'Overdue',
        ...(req.user.role === 'WARDEN' ? { buildingId: { $in: req.user.assignedBuildings || [] } } : {}),
      })
        .populate('studentId', 'name admissionNo')
        .lean(),
      GateEvent.find({ hostelId: req.user.hostelId })
        .populate('studentId', 'name admissionNo buildingId')
        .populate('cardId', 'hostelUniqueId cardNumber')
        .sort({ timestamp: -1 })
        .limit(20)
        .lean(),
    ]);

    const scopedRecent =
      req.user.role === 'WARDEN'
        ? recentEvents.filter(
            (e) =>
              !e.studentId?.buildingId ||
              (req.user.assignedBuildings || []).map(String).includes(String(e.studentId.buildingId))
          )
        : recentEvents;

    res.json({
      stats: {
        todayEntries,
        todayExits,
        currentlyInside: insideCount,
        currentlyOutside: outsideCount,
        invalidScansToday,
        blockedAttemptsToday,
        lateReturnsCount: lateReturns.length,
      },
      lateReturns,
      recentEvents: scopedRecent,
    });
  }
);

gateRouter.get(
  '/reports',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN', 'WARDEN'),
  async (req, res) => {
    const reportType = String(req.query.reportType || 'movement_history');
    const search = String(req.query.search || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

    if (reportType === 'inside' || reportType === 'outside') {
      const targetState = reportType === 'inside' ? 'INSIDE' : 'OUTSIDE';
      const stuQuery = {
        hostelId: req.user.hostelId,
        status: 'Active',
        currentGateState: targetState,
      };
      if (req.user.role === 'WARDEN') {
        stuQuery.buildingId = { $in: req.user.assignedBuildings || [] };
      }
      let students = await Student.find(stuQuery).lean();
      if (search) {
        students = students.filter(
          (s) => s.name.toLowerCase().includes(search) || s.admissionNo.toLowerCase().includes(search)
        );
      }
      const total = students.length;
      const rows = students.slice((page - 1) * limit, page * limit);
      return res.json({ reportType, total, page, limit, rows });
    }

    if (reportType === 'late_returns') {
      const leaveQuery = { hostelId: req.user.hostelId, status: 'Overdue' };
      if (req.user.role === 'WARDEN') {
        leaveQuery.buildingId = { $in: req.user.assignedBuildings || [] };
      }
      const leaves = await LeaveApplication.find(leaveQuery)
        .populate('studentId', 'name admissionNo')
        .sort({ expectedReturnAt: 1 })
        .lean();
      return res.json({ reportType, total: leaves.length, page: 1, limit: leaves.length || 20, rows: leaves });
    }

    const evQuery = { hostelId: req.user.hostelId };
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    if (reportType === 'today_entries') {
      evQuery.eventType = 'ENTRY';
      evQuery.timestamp = { $gte: startOfDay };
    } else if (reportType === 'today_exits') {
      evQuery.eventType = 'EXIT';
      evQuery.timestamp = { $gte: startOfDay };
    } else if (reportType === 'invalid_qr') {
      evQuery.eventType = 'SCAN_DENIED';
    } else if (reportType === 'blocked_card') {
      evQuery.eventType = 'SCAN_DENIED';
      evQuery.denialReason = 'Blocked ID Card';
    }

    if (req.query.from || req.query.to) {
      evQuery.timestamp = {};
      if (req.query.from) evQuery.timestamp.$gte = new Date(String(req.query.from));
      if (req.query.to) {
        const end = new Date(String(req.query.to));
        end.setHours(23, 59, 59, 999);
        evQuery.timestamp.$lte = end;
      }
    }

    let events = await GateEvent.find(evQuery)
      .populate('studentId', 'name admissionNo buildingId')
      .populate('cardId', 'hostelUniqueId cardNumber')
      .sort({ timestamp: -1 })
      .lean();

    if (req.user.role === 'WARDEN') {
      const allowed = (req.user.assignedBuildings || []).map(String);
      events = events.filter(
        (e) => !e.studentId?.buildingId || allowed.includes(String(e.studentId.buildingId))
      );
    }

    if (search) {
      events = events.filter(
        (e) =>
          (e.gateEventId || '').toLowerCase().includes(search) ||
          (e.studentId?.name || '').toLowerCase().includes(search) ||
          (e.studentId?.admissionNo || '').toLowerCase().includes(search) ||
          (e.guardName || '').toLowerCase().includes(search) ||
          (e.denialReason || '').toLowerCase().includes(search)
      );
    }

    const total = events.length;
    const rows = events.slice((page - 1) * limit, page * limit);
    return res.json({ reportType, total, page, limit, rows });
  }
);

gateRouter.get(
  '/reports/export',
  requireRoles('SECURITY', 'HOSTEL_ADMIN', 'SUPER_ADMIN', 'WARDEN'),
  async (req, res) => {
    const events = await GateEvent.find({ hostelId: req.user.hostelId })
      .populate('studentId', 'name admissionNo buildingId')
      .populate('cardId', 'hostelUniqueId')
      .sort({ timestamp: -1 })
      .limit(500)
      .lean();

    const scoped =
      req.user.role === 'WARDEN'
        ? events.filter(
            (e) =>
              !e.studentId?.buildingId ||
              (req.user.assignedBuildings || []).map(String).includes(String(e.studentId.buildingId))
          )
        : events;

    const csv = buildCsv(
      [
        { key: 'gateEventId', label: 'Event ID' },
        { key: 'eventType', label: 'Event Type' },
        { key: 'verificationStatus', label: 'Verification' },
        { key: 'denialReason', label: 'Reason' },
        { key: 'studentName', label: 'Student' },
        { key: 'admissionNo', label: 'Admission No' },
        { key: 'hostelUniqueId', label: 'Hostel ID' },
        { key: 'guardName', label: 'Guard' },
        { key: 'gateLocation', label: 'Gate' },
        { key: 'timestamp', label: 'Time (UTC)' },
      ],
      scoped.map((e) => ({
        gateEventId: e.gateEventId,
        eventType: e.eventType,
        verificationStatus: e.verificationStatus,
        denialReason: e.denialReason || '',
        studentName: e.studentId?.name || 'Unknown',
        admissionNo: e.studentId?.admissionNo || '',
        hostelUniqueId: e.cardId?.hostelUniqueId || '',
        guardName: e.guardName,
        gateLocation: e.gateLocation,
        timestamp: e.timestamp?.toISOString() || '',
      }))
    );

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'GATE_REPORT_EXPORTED',
      module: 'SmartGate',
      recordId: 'gate_events_csv',
      summary: 'Exported Gate Entry CSV report',
      ip: req.ip,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="vasatiq-gate-report.csv"');
    res.send(csv);
  }
);
