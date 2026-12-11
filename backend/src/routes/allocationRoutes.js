import express from 'express';
import { withTransaction } from '../config/db.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation, TransferRequest } from '../models/Allocation.js';
import { Bed, Room } from '../models/Structure.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertValidObjectId, assertWardenBuildingScope } from '../utils/scope.js';
import { isMinorDob } from '../utils/security.js';
import {
  allocateBedSchema,
  checkoutSchema,
  transferDecisionSchema,
  transferRequestSchema,
} from '../validators/schemas.js';

export const allocationRouter = express.Router();
allocationRouter.use(authenticate);

allocationRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };

    const allocations = await Allocation.find(query)
      .populate('studentId', 'name admissionNo buildingId')
      .populate('roomId', 'code buildingId')
      .populate('bedId', 'code')
      .sort({ createdAt: -1 })
      .lean();

    const filtered =
      req.user.role === 'WARDEN'
        ? allocations.filter((a) =>
            (req.user.assignedBuildings || []).map(String).includes(String(a.roomId?.buildingId))
          )
        : allocations;

    res.json({ allocations: filtered });
  }
);

allocationRouter.post(
  '/',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = allocateBedSchema.parse(req.body);

    const allocation = await withTransaction(async (session) => {
      const student = await Student.findById(data.studentId).session(session);
      if (!student) throw new AppError('Student not found.', 404);
      assertSameHostel(student, req.user);

      if (!['Approved', 'Active'].includes(student.status)) {
        throw new AppError('Only Approved or Active students can be allocated a bed.', 400);
      }
      if (isMinorDob(student.dob) && student.consentStatus !== 'Verified') {
        throw new AppError(
          'Minor student requires verified guardian consent before bed allocation.',
          400,
          'CONSENT_REQUIRED'
        );
      }

      const bed = await Bed.findById(data.bedId).session(session);
      if (!bed) throw new AppError('Bed not found.', 404);
      assertSameHostel(bed, req.user);

      if (bed.status !== 'Available') {
        throw new AppError(`Bed ${bed.code} is not available (${bed.status}).`, 409, 'BED_UNAVAILABLE');
      }

      const room = await Room.findById(bed.roomId).session(session);
      if (!room) throw new AppError('Room not found.', 404);
      assertSameHostel(room, req.user);

      if (room.category !== 'General' && room.category !== student.genderCategory) {
        throw new AppError(
          `Category mismatch: ${student.genderCategory} student cannot be placed in ${room.category} room.`,
          400,
          'CATEGORY_MISMATCH'
        );
      }

      const [created] = await Allocation.create(
        [
          {
            hostelId: student.hostelId,
            studentId: student._id,
            roomId: room._id,
            bedId: bed._id,
            academicYear: student.academicYear,
            startDate: data.startDate || new Date().toISOString().slice(0, 10),
            status: 'Active',
            checkInChecklist: data.checklist || {},
          },
        ],
        { session }
      );

      bed.status = 'Occupied';
      await bed.save({ session });

      student.status = 'Active';
      student.buildingId = room.buildingId;
      await student.save({ session });

      await recordAudit({
        hostelId: student.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'BED_ALLOCATED',
        module: 'Allocations',
        recordId: created._id,
        summary: `Allocated bed ${bed.code} to ${student.name} (${student.admissionNo})`,
        ip: req.ip,
        session,
      });

      return created;
    });

    res.status(201).json({ allocation });
  }
);

allocationRouter.get(
  '/transfers',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'STUDENT'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    const transfers = await TransferRequest.find(query)
      .populate('studentId', 'name admissionNo buildingId')
      .populate('fromBedId', 'code')
      .populate('requestedBedId', 'code')
      .sort({ createdAt: -1 })
      .lean();

    const filtered =
      req.user.role === 'WARDEN'
        ? transfers.filter((t) =>
            (req.user.assignedBuildings || []).map(String).includes(String(t.studentId?.buildingId))
          )
        : transfers;

    res.json({ transfers: filtered });
  }
);

allocationRouter.post(
  '/transfers',
  requireRoles('STUDENT', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const data = transferRequestSchema.parse(req.body);
    const studentId = req.user.role === 'STUDENT' ? req.user.studentId : data.studentId;
    const validStudentId = assertValidObjectId(studentId, 'studentId');

    const student = await Student.findById(validStudentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    const active = await Allocation.findOne({ studentId: student._id, hostelId: req.user.hostelId, status: 'Active' });
    if (!active) throw new AppError('No active allocation found to transfer from.', 400);

    const requestedBed = await Bed.findById(data.requestedBedId).lean();
    if (!requestedBed) throw new AppError('Requested bed not found.', 404);
    assertSameHostel(requestedBed, req.user);

    const transfer = await TransferRequest.create({
      hostelId: req.user.hostelId,
      studentId: student._id,
      fromBedId: active.bedId,
      requestedBedId: requestedBed._id,
      reason: data.reason,
    });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'TRANSFER_REQUESTED',
      module: 'Allocations',
      recordId: transfer._id,
      summary: `Requested bed transfer to ${requestedBed.code}`,
      ip: req.ip,
    });

    res.status(201).json({ transfer });
  }
);

allocationRouter.post(
  '/transfers/:id/decision',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN'),
  async (req, res) => {
    const transferId = assertValidObjectId(req.params.id, 'transfer ID');
    const { approve, notes } = transferDecisionSchema.parse(req.body);
    if (!approve && (!notes || !notes.trim())) {
      throw new AppError('Rejection reason is required.', 400, 'REASON_REQUIRED');
    }

    const result = await withTransaction(async (session) => {
      const transfer = await TransferRequest.findById(transferId).session(session);
      if (!transfer) throw new AppError('Transfer request not found.', 404);
      assertSameHostel(transfer, req.user);

      const student = await Student.findById(transfer.studentId).session(session);
      assertWardenBuildingScope(student?.buildingId, req.user, 'Access restricted to your assigned building(s).');

      if (transfer.status !== 'Pending') throw new AppError('Transfer already decided.', 409);

      if (!approve) {
        transfer.status = 'Rejected';
        transfer.reviewedBy = req.user.name;
        transfer.decisionNotes = notes.trim();
        await transfer.save({ session });
        await recordAudit({
          hostelId: transfer.hostelId,
          actor: req.user.name,
          actorUserId: req.user._id,
          action: 'TRANSFER_REJECTED',
          module: 'Allocations',
          recordId: transfer._id,
          summary: `Rejected transfer ${transfer._id}: ${transfer.decisionNotes}`,
          ip: req.ip,
          session,
        });
        return transfer;
      }

      const oldAlloc = await Allocation.findOne({
        studentId: transfer.studentId,
        hostelId: transfer.hostelId,
        status: 'Active',
      }).session(session);
      const newBed = await Bed.findById(transfer.requestedBedId).session(session);
      if (!newBed || String(newBed.hostelId) !== String(transfer.hostelId) || newBed.status !== 'Available') {
        throw new AppError('Target bed is not available.', 409, 'BED_UNAVAILABLE');
      }
      const newRoom = await Room.findById(newBed.roomId).session(session);

      if (oldAlloc) {
        oldAlloc.status = 'Closed';
        oldAlloc.endDate = new Date().toISOString().slice(0, 10);
        await oldAlloc.save({ session });

        await Bed.findByIdAndUpdate(oldAlloc.bedId, { status: 'Available' }, { session });
      }

      await Allocation.create(
        [
          {
            hostelId: transfer.hostelId,
            studentId: transfer.studentId,
            roomId: newRoom._id,
            bedId: newBed._id,
            academicYear: oldAlloc?.academicYear || '2026-27',
            startDate: new Date().toISOString().slice(0, 10),
            status: 'Active',
          },
        ],
        { session }
      );

      newBed.status = 'Occupied';
      await newBed.save({ session });

      if (student) {
        student.buildingId = newRoom.buildingId;
        await student.save({ session });
      }

      transfer.status = 'Approved';
      transfer.reviewedBy = req.user.name;
      transfer.decisionNotes = notes || 'Approved and transferred.';
      await transfer.save({ session });

      await recordAudit({
        hostelId: transfer.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'TRANSFER_APPROVED',
        module: 'Allocations',
        recordId: transfer._id,
        summary: `Transferred student to bed ${newBed.code}`,
        ip: req.ip,
        session,
      });

      return transfer;
    });

    res.json({ transfer: result });
  }
);

allocationRouter.post(
  '/:id/checkout',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'allocation ID');
    const data = checkoutSchema.parse(req.body);
    if (!data.duesCleared || !data.propertyReturned) {
      throw new AppError(
        'Dues clearance and hostel property return checks must be confirmed before check-out.',
        400,
        'CHECKOUT_PRECONDITIONS_UNMET'
      );
    }

    const updated = await withTransaction(async (session) => {
      const alloc = await Allocation.findById(id).session(session);
      if (!alloc || alloc.status !== 'Active') {
        throw new AppError('Active allocation not found.', 404);
      }
      assertSameHostel(alloc, req.user);

      alloc.status = 'Checked Out';
      alloc.endDate = new Date().toISOString().slice(0, 10);
      alloc.checkOutDetails = {
        checkedOutAt: new Date(),
        inspectionNotes: data.inspectionNotes || 'Room inspected.',
        depositRefundPaise: data.depositRefundPaise,
        processedBy: req.user.name,
      };
      await alloc.save({ session });

      const bed = await Bed.findByIdAndUpdate(
        alloc.bedId,
        { status: 'Available' },
        { returnDocument: 'after', session }
      );
      const student = await Student.findByIdAndUpdate(
        alloc.studentId,
        { status: 'Checked Out' },
        { returnDocument: 'after', session }
      );

      await recordAudit({
        hostelId: alloc.hostelId,
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'STUDENT_CHECKOUT',
        module: 'Allocations',
        recordId: alloc._id,
        summary: `Checked out ${student?.name} and freed bed ${bed?.code}`,
        ip: req.ip,
        session,
      });

      return alloc;
    });

    res.json({ allocation: updated });
  }
);
