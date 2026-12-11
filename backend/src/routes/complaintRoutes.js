import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { getNextSequence } from '../models/Finance.js';
import { COMPLAINT_TRANSITIONS, Complaint, MaintenanceTask } from '../models/Operations.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { complaintSchema, complaintTransitionSchema } from '../validators/schemas.js';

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

    if (req.query.status && req.query.status !== 'ALL') query.status = req.query.status;
    if (req.query.priority && req.query.priority !== 'ALL') query.priority = req.query.priority;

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
    const student = await Student.findById(targetStudentId);
    if (!student) throw new AppError('Student record not found.', 404);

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
    const data = complaintTransitionSchema.parse(req.body);
    const item = await Complaint.findById(req.params.id);
    if (!item) throw new AppError('Complaint not found.', 404);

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
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'COMPLAINT_STATUS_CHANGED',
      module: 'Complaints',
      recordId: item.ticketNumber,
      summary: `Moved complaint ${item.ticketNumber} to ${data.nextStatus}`,
      ip: req.ip,
    });

    res.json({ complaint: item });
  }
);

complaintRouter.post(
  '/maintenance-tasks',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'MAINTENANCE'),
  async (req, res) => {
    const task = await MaintenanceTask.create({
      hostelId: req.user.hostelId,
      title: req.body.title,
      location: req.body.location,
      scheduledDate: req.body.scheduledDate,
      assignedTo: req.body.assignedTo || 'Maintenance Team',
      notes: req.body.notes || '',
    });

    res.status(201).json({ task });
  }
);
