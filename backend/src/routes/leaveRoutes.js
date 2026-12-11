import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { getNextSequence } from '../models/Finance.js';
import { LeaveApplication } from '../models/Operations.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import {
  assertSameHostel,
  assertStudentOwnershipScope,
  assertValidObjectId,
  assertWardenBuildingScope,
} from '../utils/scope.js';
import { isMinorDob } from '../utils/security.js';
import {
  leaveApplySchema,
  leaveGuardianDecisionSchema,
  leaveWardenDecisionSchema,
} from '../validators/schemas.js';

export const leaveRouter = express.Router();
leaveRouter.use(authenticate);

leaveRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    else if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };
    else if (req.user.role === 'WARDEN') query.buildingId = { $in: req.user.assignedBuildings || [] };

    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'ALL') {
      query.status = req.query.status;
    }

    const leaves = await LeaveApplication.find(query)
      .populate('studentId', 'name admissionNo dob guardianId')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ leaves });
  }
);

leaveRouter.post(
  '/',
  requireRoles('STUDENT', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const data = leaveApplySchema.parse(req.body);
    const from = new Date(data.fromAt);
    const ret = new Date(data.expectedReturnAt);
    if (Number.isNaN(from.getTime()) || Number.isNaN(ret.getTime())) {
      throw new AppError('Invalid departure or return date.', 400);
    }
    if (!data.isEmergencyException && from < new Date(Date.now() - 15 * 60 * 1000)) {
      throw new AppError(
        'Past departure dates are rejected unless an authorized emergency exception is recorded.',
        400,
        'PAST_DATE_REJECTED'
      );
    }
    if (ret <= from) {
      throw new AppError('Expected return must be after departure time.', 400);
    }

    const targetStudentId = req.user.role === 'STUDENT' ? req.user.studentId : data.studentId;
    const validId = assertValidObjectId(targetStudentId, 'studentId');
    const student = await Student.findById(validId);
    if (!student) throw new AppError('Student record not found.', 404);
    assertSameHostel(student, req.user);

    const minor = isMinorDob(student.dob);
    const seq = await getNextSequence('leave_2026');
    const outpassNumber = `LVE-${200 + seq}`;

    const leave = await LeaveApplication.create({
      outpassNumber,
      hostelId: student.hostelId,
      buildingId: student.buildingId,
      studentId: student._id,
      type: data.type,
      fromAt: from,
      expectedReturnAt: ret,
      destination: data.destination,
      reason: data.reason,
      accompanyingPerson: data.accompanyingPerson,
      isEmergencyException: Boolean(data.isEmergencyException),
      status: minor ? 'Guardian Pending' : 'Warden Pending',
    });

    await recordAudit({
      hostelId: student.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'LEAVE_APPLIED',
      module: 'Leave',
      recordId: outpassNumber,
      summary: `${student.name} applied for ${data.type} (${leave.status})`,
      ip: req.ip,
    });

    res.status(201).json({ leave });
  }
);

leaveRouter.patch(
  '/:id/guardian-decision',
  requireRoles('GUARDIAN', 'WARDEN', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'leave ID');
    const data = leaveGuardianDecisionSchema.parse(req.body);
    const leave = await LeaveApplication.findById(id);
    if (!leave) throw new AppError('Leave request not found.', 404);
    assertSameHostel(leave, req.user);
    assertStudentOwnershipScope(leave.studentId, req.user, 'You can only approve leave for your own ward.');
    assertWardenBuildingScope(leave.buildingId, req.user, 'Access restricted to your assigned block.');

    if (leave.status !== 'Guardian Pending') {
      throw new AppError('Leave is not awaiting guardian decision.', 409);
    }

    leave.guardianApproval = {
      approved: data.approve,
      method: data.method,
      phoneCalled: data.phoneCalled || null,
      calledAt: new Date(),
      notes: data.notes || '',
      by: req.user.name,
    };
    leave.status = data.approve ? 'Warden Pending' : 'Rejected';
    await leave.save();

    await recordAudit({
      hostelId: leave.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: data.approve ? 'LEAVE_GUARDIAN_APPROVED' : 'LEAVE_GUARDIAN_REJECTED',
      module: 'Leave',
      recordId: leave.outpassNumber,
      summary: `Guardian decision (${data.method}) for ${leave.outpassNumber}: ${data.approve ? 'Approved' : 'Rejected'}`,
      ip: req.ip,
    });

    res.json({ leave });
  }
);

leaveRouter.patch(
  '/:id/warden-decision',
  requireRoles('WARDEN', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'leave ID');
    const data = leaveWardenDecisionSchema.parse(req.body);
    const leave = await LeaveApplication.findById(id);
    if (!leave) throw new AppError('Leave request not found.', 404);
    assertSameHostel(leave, req.user);
    assertWardenBuildingScope(leave.buildingId, req.user, 'Access restricted to your assigned block.');

    const student = await Student.findById(leave.studentId);
    if (data.approve && student && isMinorDob(student.dob) && !leave.guardianApproval?.approved) {
      throw new AppError(
        'Minor leave requires Guardian Approval before Warden approval.',
        400,
        'GUARDIAN_APPROVAL_REQUIRED'
      );
    }
    if (!data.approve && (!data.notes || !data.notes.trim())) {
      throw new AppError('Rejection reason is required.', 400);
    }

    leave.wardenDecision = {
      approved: data.approve,
      by: req.user.name,
      at: new Date(),
      notes: data.notes || '',
    };
    leave.status = data.approve ? 'Approved' : 'Rejected';
    await leave.save();

    await recordAudit({
      hostelId: leave.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: data.approve ? 'LEAVE_WARDEN_APPROVED' : 'LEAVE_WARDEN_REJECTED',
      module: 'Leave',
      recordId: leave.outpassNumber,
      summary: `Warden ${data.approve ? 'approved' : 'rejected'} leave ${leave.outpassNumber}`,
      ip: req.ip,
    });

    res.json({ leave });
  }
);

leaveRouter.post(
  '/:id/exit',
  requireRoles('WARDEN', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'leave ID');
    const leave = await LeaveApplication.findById(id);
    if (!leave || leave.status !== 'Approved') {
      throw new AppError('Only Approved leave requests can be marked Exited.', 400);
    }
    assertSameHostel(leave, req.user);
    assertWardenBuildingScope(leave.buildingId, req.user, 'Access restricted to your assigned block.');

    leave.status = 'Exited';
    leave.exitedAt = new Date();
    await leave.save();

    await recordAudit({
      hostelId: leave.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'LEAVE_EXITED',
      module: 'Leave',
      recordId: leave.outpassNumber,
      summary: `Recorded hostel exit for ${leave.outpassNumber}`,
      ip: req.ip,
    });

    res.json({ leave });
  }
);

leaveRouter.post(
  '/:id/return',
  requireRoles('WARDEN', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'leave ID');
    const leave = await LeaveApplication.findById(id);
    if (!leave || !['Exited', 'Overdue'].includes(leave.status)) {
      throw new AppError('Only Exited or Overdue leave requests can be marked Returned.', 400);
    }
    assertSameHostel(leave, req.user);
    assertWardenBuildingScope(leave.buildingId, req.user, 'Access restricted to your assigned block.');

    leave.status = 'Returned';
    leave.returnedAt = new Date();
    await leave.save();

    await recordAudit({
      hostelId: leave.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'LEAVE_RETURNED',
      module: 'Leave',
      recordId: leave.outpassNumber,
      summary: `Recorded hostel return for ${leave.outpassNumber}`,
      ip: req.ip,
    });

    res.json({ leave });
  }
);
