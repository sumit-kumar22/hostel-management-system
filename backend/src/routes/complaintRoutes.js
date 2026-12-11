import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { getNextSequence } from '../models/Finance.js';
import { COMPLAINT_TRANSITIONS, Complaint, MaintenanceTask } from '../models/Operations.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertValidObjectId, assertWardenBuildingScope } from '../utils/scope.js';
import { complaintSchema, complaintTransitionSchema, maintenanceTaskSchema } from '../validators/schemas.js';

export const complaintRouter = express.Router();
complaintRouter.use(authenticate);

complaintRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'MAINTENANCE', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };

    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    else if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };
    else if (req.user.role === 'WARDEN') query.buildingId = { $in: req.user.assignedBuildings || [] };
    else if (req.user.role === 'MAINTENANCE') {
      query.$or = [{ assignedTo: req.user.name }, { status: 'Assigned' }];
    }

    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'ALL') {
      query.status = req.query.status;
    }
    if (typeof req.query.priority === 'string' && req.query.priority && req.query.priority !== 'ALL') {
      query.priority = req.query.priority;
    }

    const [items, maintenanceTasks] = await Promise.all([
      Complaint.find(query).populate('studentId', 'name admissionNo').sort({ createdAt: -1 }).lean(),
      MaintenanceTask.find({ hostelId: req.user.hostelId }).sort({ createdAt: -1 }).lean(),
    ]);

    const hideInternal = ['STUDENT', 'GUARDIAN'].includes(req.user.role);
    const complaints = items.map((c) => {
      const obj = {
        ...c,
        studentName: c.studentId?.name || '—',
        allowedNext: COMPLAINT_TRANSITIONS[c.status] || [],
      };
      if (hideInternal) delete obj.internalNotes;
      return obj;
    });

    res.json({ complaints, maintenanceTasks });
  }
);

complaintRouter.post(
  '/',
  requireRoles('STUDENT', 'HOSTEL_ADMIN', 'SUPER_ADMIN'),
  async (req, res) => {
    const data = complaintSchema.parse(req.body);
    const targetStudentId = req.user.role === 'STUDENT' ? req.user.studentId : data.studentId;
    const validId = assertValidObjectId(targetStudentId, 'studentId');

    const student = await Student.findById(validId);
    if (!student) throw new AppError('Student record not found.', 404);
    assertSameHostel(student, req.user);

    const seq = await getNextSequence('complaint_2026');
    const ticketNumber = `CMP-${100 + seq}`;

    const complaint = await Complaint.create({
      ticketNumber,
      hostelId: student.hostelId,
      buildingId: student.buildingId,
      studentId: student._id,
      category: data.category,
      title: data.title,
      description: data.description,
      location: data.location,
      priority: data.priority,
      status: 'Submitted',
      dueAt: new Date(Date.now() + 72 * 3600 * 1000),
      history: [{ status: 'Submitted', by: req.user.name, note: 'Complaint raised' }],
    });

    await recordAudit({
      hostelId: student.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'COMPLAINT_CREATED',
      module: 'Complaints',
      recordId: ticketNumber,
      summary: `Raised ${data.priority} complaint ${ticketNumber}: ${data.title}`,
      ip: req.ip,
    });

    res.status(201).json({ complaint });
  }
);

complaintRouter.patch(
  '/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'MAINTENANCE', 'STUDENT'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'complaint ID');
    const data = complaintTransitionSchema.parse(req.body);
    const item = await Complaint.findById(id);
    if (!item) throw new AppError('Complaint not found.', 404);
    assertSameHostel(item, req.user);
    assertWardenBuildingScope(item.buildingId, req.user, 'Access restricted to your assigned building(s).');

    if (req.user.role === 'MAINTENANCE') {
      if (item.assignedTo && item.assignedTo !== req.user.name) {
        throw new AppError('Ticket is assigned to another maintenance staff member.', 403, 'FORBIDDEN');
      }
      if (!['Assigned', 'In Progress'].includes(item.status)) {
        throw new AppError('Maintenance staff can only work on Assigned or In Progress tickets.', 403, 'FORBIDDEN');
      }
    }

    if (req.user.role === 'STUDENT') {
      if (String(item.studentId) !== String(req.user.studentId)) {
        throw new AppError('Access denied.', 403, 'FORBIDDEN');
      }
      if (!['Closed', 'Reopened'].includes(data.nextStatus)) {
        throw new AppError('Students can only confirm Closed or Reopen a resolved ticket.', 403, 'FORBIDDEN');
      }
    }

    const allowed = COMPLAINT_TRANSITIONS[item.status] || [];
    if (!allowed.includes(data.nextStatus)) {
      throw new AppError(`Invalid transition from ${item.status} to ${data.nextStatus}.`, 400, 'INVALID_TRANSITION');
    }

    if (item.status === 'Under Review' && data.nextStatus === 'Closed' && (!data.note || !data.note.trim())) {
      throw new AppError('Closing an invalid or duplicate ticket requires a reason.', 400, 'REASON_REQUIRED');
    }

    if (data.nextStatus === 'Assigned' && !data.assignedTo && !item.assignedTo) {
      throw new AppError('Please assign a maintenance staff member.', 400);
    }

    item.status = data.nextStatus;
    if (data.assignedTo) item.assignedTo = data.assignedTo;
    if (data.internalNote !== undefined && req.user.role !== 'STUDENT') {
      item.internalNotes = data.internalNote;
    }
    item.history.push({
      status: data.nextStatus,
      by: req.user.name,
      note: data.note || `Moved to ${data.nextStatus}`,
    });
    await item.save();

    await recordAudit({
      hostelId: item.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'COMPLAINT_STATUS_CHANGED',
      module: 'Complaints',
      recordId: item.ticketNumber,
      summary: `Moved complaint ${item.ticketNumber} to ${data.nextStatus}`,
      ip: req.ip,
    });

    const responseComplaint = item.toObject();
    if (req.user.role === 'STUDENT') {
      delete responseComplaint.internalNotes;
    }

    res.json({ complaint: responseComplaint });
  }
);

complaintRouter.post(
  '/maintenance-tasks',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'MAINTENANCE'),
  async (req, res) => {
    const data = maintenanceTaskSchema.parse(req.body);
    const task = await MaintenanceTask.create({
      hostelId: req.user.hostelId,
      title: data.title,
      location: data.location,
      scheduledDate: data.scheduledDate,
      assignedTo: data.assignedTo || 'Maintenance Team',
      notes: data.notes || '',
    });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'MAINTENANCE_TASK_CREATED',
      module: 'Complaints',
      recordId: task._id,
      summary: `Scheduled maintenance task: ${task.title}`,
      ip: req.ip,
    });

    res.status(201).json({ task });
  }
);
