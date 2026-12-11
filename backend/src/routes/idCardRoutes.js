import express from 'express';
import { withTransaction } from '../config/db.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation } from '../models/Allocation.js';
import { getNextSequence } from '../models/Finance.js';
import { CardReplacementHistory, QRVerificationToken, StudentIDCard } from '../models/Gate.js';
import { Building, Floor, Hostel, Room, Bed } from '../models/Structure.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertValidObjectId, assertWardenBuildingScope } from '../utils/scope.js';
import { generateOpaqueToken, sha256 } from '../utils/security.js';
import {
  idCardBlockSchema,
  idCardBulkSchema,
  idCardGenerateSchema,
  idCardReplaceSchema,
} from '../validators/schemas.js';

export const idCardRouter = express.Router();
idCardRouter.use(authenticate);

function buildDefaultExpiry(academicYear) {
  const parts = String(academicYear || '').split('-');
  if (parts.length === 2 && /^\d{2}$/.test(parts[1])) {
    return `20${parts[1]}-05-31`;
  }
  const nextYear = new Date().getUTCFullYear() + 1;
  return `${nextYear}-05-31`;
}

async function enrichCards(cards) {
  if (!cards.length) return [];
  const studentIds = [...new Set(cards.map((c) => String(c.studentId)))];
  const cardIds = cards.map((c) => c._id);

  const [students, allocations, tokens, hostels] = await Promise.all([
    Student.find({ _id: { $in: studentIds } }).lean(),
    Allocation.find({ studentId: { $in: studentIds }, status: 'Active' }).lean(),
    QRVerificationToken.find({ cardId: { $in: cardIds }, status: 'Active' }).lean(),
    Hostel.find().lean(),
  ]);

  const roomIds = allocations.map((a) => a.roomId);
  const bedIds = allocations.map((a) => a.bedId);
  const [rooms, beds] = await Promise.all([
    Room.find({ _id: { $in: roomIds } }).lean(),
    Bed.find({ _id: { $in: bedIds } }).lean(),
  ]);
  const buildingIds = rooms.map((r) => r.buildingId);
  const floorIds = rooms.map((r) => r.floorId);
  const [buildings, floors] = await Promise.all([
    Building.find({ _id: { $in: buildingIds } }).lean(),
    Floor.find({ _id: { $in: floorIds } }).lean(),
  ]);

  return cards.map((c) => {
    const stu = students.find((s) => String(s._id) === String(c.studentId));
    const alloc = allocations.find((a) => String(a.studentId) === String(c.studentId));
    const room = alloc ? rooms.find((r) => String(r._id) === String(alloc.roomId)) : null;
    const bed = alloc ? beds.find((b) => String(b._id) === String(alloc.bedId)) : null;
    const building = room ? buildings.find((b) => String(b._id) === String(room.buildingId)) : null;
    const floor = room ? floors.find((f) => String(f._id) === String(room.floorId)) : null;
    const hostel = hostels.find((h) => String(h._id) === String(c.hostelId));
    const token = tokens.find((t) => String(t.cardId) === String(c._id));

    return {
      ...c,
      id: c._id,
      studentName: stu?.name || '—',
      admissionNo: stu?.admissionNo || '—',
      classCourse: stu?.classCourse || '—',
      studentStatus: stu?.status || '—',
      photoUrl: c.photoUrl || stu?.photoUrl || '',
      hostelName: hostel?.name || 'Vidya Bhavan School Hostel',
      buildingName: building?.name || 'Unallocated',
      floorName: floor?.name || '—',
      floorNumber: floor?.number ?? '—',
      roomCode: room?.code || 'Unallocated',
      bedCode: bed?.code || '—',
      qrToken: token?.qrToken || null,
    };
  });
}

async function issueCardForStudent({ student, hostelId, expiryDate, action, reason, actor, session }) {
  const alloc = await Allocation.findOne({ studentId: student._id, hostelId, status: 'Active' }).session(session);
  if (!['Approved', 'Active'].includes(student.status) || !alloc) {
    throw new AppError(
      'Student must have an Approved/Active admission and an active room/bed allocation before issuing an ID card.',
      400,
      'STUDENT_NOT_ELIGIBLE'
    );
  }

  const cardSeq = await getNextSequence('idcard_2026', session);
  const cardNumber = `CRD-2026-${String(cardSeq).padStart(4, '0')}`;
  const existingCard = await StudentIDCard.findOne({ studentId: student._id }).sort({ createdAt: -1 }).session(session);
  const hostelUniqueId = existingCard?.hostelUniqueId || `VAS-2026-${String(cardSeq).padStart(4, '0')}`;

  const issueDate = new Date().toISOString().slice(0, 10);
  const exp = expiryDate || buildDefaultExpiry(student.academicYear);

  const [card] = await StudentIDCard.create(
    [
      {
        hostelId,
        studentId: student._id,
        hostelUniqueId,
        cardNumber,
        photoUrl: student.photoUrl || '',
        academicYear: student.academicYear,
        issueDate,
        expiryDate: exp,
        status: 'Active',
        issuedBy: actor.name,
      },
    ],
    { session }
  );

  // Opaque random revocable token containing ZERO PII
  const rawQrToken = `VSQ.${generateOpaqueToken(20)}`;
  await QRVerificationToken.create(
    [
      {
        hostelId,
        cardId: card._id,
        studentId: student._id,
        tokenHash: sha256(rawQrToken),
        qrToken: rawQrToken,
        status: 'Active',
        expiresAt: new Date(`${exp}T23:59:59Z`),
      },
    ],
    { session }
  );

  await CardReplacementHistory.create(
    [
      {
        hostelId,
        studentId: student._id,
        oldCardId: existingCard?._id || null,
        newCardId: card._id,
        action: action || 'Issued',
        reason: reason || 'Initial card issuance',
        performedBy: actor.name,
      },
    ],
    { session }
  );

  return { card, rawQrToken };
}

idCardRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'ALL') {
      query.status = req.query.status;
    }

    const cards = await StudentIDCard.find(query).sort({ createdAt: -1 }).lean();
    let enriched = await enrichCards(cards);

    if (req.user.role === 'WARDEN') {
      const stuBuildingMap = new Map(
        (await Student.find({ hostelId: req.user.hostelId }, '_id buildingId').lean()).map((s) => [
          String(s._id),
          String(s.buildingId || ''),
        ])
      );
      const allowed = (req.user.assignedBuildings || []).map(String);
      enriched = enriched.filter((c) => allowed.includes(stuBuildingMap.get(String(c.studentId))));
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim().toLowerCase();
      enriched = enriched.filter(
        (c) =>
          c.studentName.toLowerCase().includes(q) ||
          c.admissionNo.toLowerCase().includes(q) ||
          c.hostelUniqueId.toLowerCase().includes(q) ||
          c.cardNumber.toLowerCase().includes(q)
      );
    }

    const history = await CardReplacementHistory.find({ hostelId: req.user.hostelId })
      .populate('studentId', 'name admissionNo')
      .sort({ timestamp: -1 })
      .limit(100)
      .lean();

    res.json({ cards: enriched, history });
  }
);

idCardRouter.get('/my-card', requireRoles('STUDENT'), async (req, res) => {
  const cards = await StudentIDCard.find({ studentId: req.user.studentId, hostelId: req.user.hostelId })
    .sort({ createdAt: -1 })
    .lean();
  const enriched = await enrichCards(cards);
  const activeCard = enriched.find((c) => c.status === 'Active') || enriched[0] || null;
  const history = await CardReplacementHistory.find({ studentId: req.user.studentId, hostelId: req.user.hostelId })
    .sort({ timestamp: -1 })
    .lean();

  res.json({ card: activeCard, cards: enriched, history });
});

idCardRouter.get(
  '/student/:studentId',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'STUDENT'),
  async (req, res) => {
    const studentId = assertValidObjectId(req.params.studentId, 'student ID');
    if (req.user.role === 'STUDENT' && String(studentId) !== String(req.user.studentId)) {
      throw new AppError('Students can only view their own Hostel ID card.', 403, 'FORBIDDEN');
    }

    const student = await Student.findById(studentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);
    assertWardenBuildingScope(student.buildingId, req.user, 'Access restricted to your assigned building(s).');

    const cards = await StudentIDCard.find({ studentId: student._id, hostelId: req.user.hostelId })
      .sort({ createdAt: -1 })
      .lean();
    const enriched = await enrichCards(cards);
    const history = await CardReplacementHistory.find({ studentId: student._id, hostelId: req.user.hostelId })
      .sort({ timestamp: -1 })
      .lean();

    res.json({ card: enriched[0] || null, cards: enriched, history });
  }
);

idCardRouter.post(
  '/generate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const { studentId, expiryDate } = idCardGenerateSchema.parse(req.body);

    const created = await withTransaction(async (session) => {
      const student = await Student.findById(studentId).session(session);
      if (!student) throw new AppError('Student not found.', 404);
      assertSameHostel(student, req.user);

      const activeExisting = await StudentIDCard.findOne({
        studentId: student._id,
        status: 'Active',
      }).session(session);
      if (activeExisting) {
        throw new AppError(
          'Student already has an Active ID card. Use Replace or Regenerate QR instead.',
          409,
          'ACTIVE_CARD_EXISTS'
        );
      }

      const result = await issueCardForStudent({
        student,
        hostelId: req.user.hostelId,
        expiryDate,
        action: 'Issued',
        reason: 'Admin issued Hostel ID Card',
        actor: req.user,
        session,
      });

      await recordAudit({
        hostelId: req.user.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'ID_CARD_GENERATED',
        module: 'IDCards',
        recordId: result.card.cardNumber,
        summary: `Generated Hostel ID Card ${result.card.cardNumber} (${result.card.hostelUniqueId}) for ${student.name}`,
        ip: req.ip,
        session,
      });

      return result;
    });

    const [enriched] = await enrichCards([created.card.toObject()]);
    res.status(201).json({ card: enriched });
  }
);

idCardRouter.post(
  '/bulk-generate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const { expiryDate } = idCardBulkSchema.parse(req.body || {});
    const activeAllocations = await Allocation.find({
      hostelId: req.user.hostelId,
      status: 'Active',
    }).lean();
    const allocatedStudentIds = activeAllocations.map((a) => a.studentId);

    const students = await Student.find({
      _id: { $in: allocatedStudentIds },
      hostelId: req.user.hostelId,
      status: { $in: ['Approved', 'Active'] },
    });

    const existingActiveCards = await StudentIDCard.find({
      studentId: { $in: allocatedStudentIds },
      hostelId: req.user.hostelId,
      status: 'Active',
    }).lean();
    const hasActiveSet = new Set(existingActiveCards.map((c) => String(c.studentId)));

    const generated = [];
    for (const student of students) {
      if (hasActiveSet.has(String(student._id))) continue;
      const result = await withTransaction(async (session) =>
        issueCardForStudent({
          student,
          hostelId: req.user.hostelId,
          expiryDate,
          action: 'Issued',
          reason: 'Bulk ID card generation',
          actor: req.user,
          session,
        })
      );
      generated.push(result.card);
    }

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'ID_CARDS_BULK_GENERATED',
      module: 'IDCards',
      recordId: `BULK-${generated.length}`,
      summary: `Bulk generated ${generated.length} Student Hostel ID cards`,
      ip: req.ip,
    });

    res.status(201).json({ count: generated.length });
  }
);

idCardRouter.post(
  '/:cardId/block',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const cardId = assertValidObjectId(req.params.cardId, 'card ID');
    const { reason } = idCardBlockSchema.parse(req.body);

    const updated = await withTransaction(async (session) => {
      const card = await StudentIDCard.findById(cardId).session(session);
      if (!card) throw new AppError('ID card not found.', 404);
      assertSameHostel(card, req.user);
      if (card.status === 'Blocked') throw new AppError('ID card is already blocked.', 409);

      card.status = 'Blocked';
      card.blockReason = reason;
      card.blockedBy = req.user.name;
      card.blockedAt = new Date();
      await card.save({ session });

      await QRVerificationToken.updateMany(
        { cardId: card._id, status: 'Active' },
        { status: 'Revoked', revokedAt: new Date(), revokedReason: `Card blocked: ${reason}` },
        { session }
      );

      await CardReplacementHistory.create(
        [
          {
            hostelId: card.hostelId,
            studentId: card.studentId,
            oldCardId: card._id,
            action: 'Blocked',
            reason,
            performedBy: req.user.name,
          },
        ],
        { session }
      );

      await recordAudit({
        hostelId: card.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'ID_CARD_BLOCKED',
        module: 'IDCards',
        recordId: card.cardNumber,
        summary: `Blocked ID card ${card.cardNumber} and revoked QR token: ${reason}`,
        ip: req.ip,
        session,
      });

      return card;
    });

    res.json({ card: updated });
  }
);

idCardRouter.post(
  '/:cardId/replace',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const cardId = assertValidObjectId(req.params.cardId, 'card ID');
    const body = idCardReplaceSchema.parse(req.body || {});
    const reason = body.reason || 'Lost card replacement';

    const replaced = await withTransaction(async (session) => {
      const oldCard = await StudentIDCard.findById(cardId).session(session);
      if (!oldCard) throw new AppError('Original ID card not found.', 404);
      assertSameHostel(oldCard, req.user);

      const student = await Student.findById(oldCard.studentId).session(session);
      if (!student) throw new AppError('Student not found.', 404);

      oldCard.status = body.markLost === false ? 'Replaced' : 'Lost';
      oldCard.blockReason = reason;
      oldCard.replacementRequested = false;
      await oldCard.save({ session });

      await QRVerificationToken.updateMany(
        { studentId: student._id, status: 'Active' },
        { status: 'Revoked', revokedAt: new Date(), revokedReason: `Replaced: ${reason}` },
        { session }
      );

      const newIssued = await issueCardForStudent({
        student,
        hostelId: oldCard.hostelId,
        expiryDate: body.expiryDate || oldCard.expiryDate,
        action: 'Replaced Lost',
        reason,
        actor: req.user,
        session,
      });

      await recordAudit({
        hostelId: oldCard.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'ID_CARD_REPLACED',
        module: 'IDCards',
        recordId: newIssued.card.cardNumber,
        summary: `Replaced card ${oldCard.cardNumber} with ${newIssued.card.cardNumber}; old QR revoked`,
        ip: req.ip,
        session,
      });

      return newIssued;
    });

    const [enriched] = await enrichCards([replaced.card.toObject()]);
    res.status(201).json({ card: enriched });
  }
);

idCardRouter.post(
  '/:cardId/regenerate-qr',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const cardId = assertValidObjectId(req.params.cardId, 'card ID');
    const body = idCardReplaceSchema.parse(req.body || {});
    const reason = body.reason || 'Security QR rotation';

    const card = await withTransaction(async (session) => {
      const target = await StudentIDCard.findById(cardId).session(session);
      if (!target) throw new AppError('ID card not found.', 404);
      assertSameHostel(target, req.user);
      if (target.status !== 'Active') {
        throw new AppError('Only Active ID cards can regenerate QR tokens.', 400);
      }

      await QRVerificationToken.updateMany(
        { cardId: target._id, status: 'Active' },
        { status: 'Revoked', revokedAt: new Date(), revokedReason: reason },
        { session }
      );

      const rawQrToken = `VSQ.${generateOpaqueToken(20)}`;
      await QRVerificationToken.create(
        [
          {
            hostelId: target.hostelId,
            cardId: target._id,
            studentId: target.studentId,
            tokenHash: sha256(rawQrToken),
            qrToken: rawQrToken,
            status: 'Active',
            expiresAt: new Date(`${target.expiryDate}T23:59:59Z`),
          },
        ],
        { session }
      );

      await CardReplacementHistory.create(
        [
          {
            hostelId: target.hostelId,
            studentId: target.studentId,
            oldCardId: target._id,
            newCardId: target._id,
            action: 'QR Regenerated',
            reason,
            performedBy: req.user.name,
          },
        ],
        { session }
      );

      await recordAudit({
        hostelId: target.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'QR_TOKEN_REGENERATED',
        module: 'IDCards',
        recordId: target.cardNumber,
        summary: `Regenerated QR token for ${target.cardNumber} and revoked old token`,
        ip: req.ip,
        session,
      });

      return target;
    });

    const [enriched] = await enrichCards([card.toObject()]);
    res.json({ card: enriched });
  }
);

idCardRouter.post('/my-card/request-replacement', requireRoles('STUDENT'), async (req, res) => {
  const { reason } = idCardBlockSchema.parse(req.body);

  const card = await StudentIDCard.findOne({
    studentId: req.user.studentId,
    hostelId: req.user.hostelId,
  }).sort({ createdAt: -1 });
  if (!card) throw new AppError('No Hostel ID card found for your account.', 404);

  card.replacementRequested = true;
  card.replacementRequestReason = reason;
  await card.save();

  await CardReplacementHistory.create({
    hostelId: card.hostelId,
    studentId: req.user.studentId,
    oldCardId: card._id,
    action: 'Replacement Requested',
    reason,
    performedBy: req.user.name,
  });

  await recordAudit({
    hostelId: card.hostelId,
    actor: req.user.name,
    actorUserId: req.user._id,
    action: 'ID_CARD_REPLACEMENT_REQUESTED',
    module: 'IDCards',
    recordId: card.cardNumber,
    summary: `Student requested replacement for ${card.cardNumber}: ${reason}`,
    ip: req.ip,
  });

  res.json({ card });
});
