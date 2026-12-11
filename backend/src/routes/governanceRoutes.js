import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { AuditLog } from '../models/AuditLog.js';
import { Invoice } from '../models/Finance.js';
import { Notice, Notification, Staff, SupportRequest } from '../models/Governance.js';
import { Complaint } from '../models/Operations.js';
import { Session } from '../models/Session.js';
import { Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertValidObjectId } from '../utils/scope.js';
import { buildCsv } from '../utils/security.js';
import {
  noticeSchema,
  staffDeactivateSchema,
  staffRoleUpdateSchema,
  staffSchema,
  supportRequestSchema,
} from '../validators/schemas.js';

export const governanceRouter = express.Router();
governanceRouter.use(authenticate);

// Notices
governanceRouter.get('/notices', async (req, res) => {
  const query = { hostelId: req.user.hostelId };
  if (typeof req.query.type === 'string' && req.query.type && req.query.type !== 'ALL') {
    query.type = req.query.type;
  }
  const notices = await Notice.find(query).sort({ pinned: -1, publishedAt: -1 }).lean();
  res.json({ notices });
});

governanceRouter.post(
  '/notices',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN'),
  async (req, res) => {
    const data = noticeSchema.parse(req.body);
    const notice = await Notice.create({
      hostelId: req.user.hostelId,
      type: data.type,
      title: data.title,
      body: data.body,
      targetAudience: data.targetAudience || 'All Residents & Staff',
      pinned: Boolean(data.pinned),
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      publishedBy: req.user.name,
    });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'NOTICE_PUBLISHED',
      module: 'Notices',
      recordId: notice._id,
      summary: `Published ${notice.type} notice: ${notice.title}`,
      ip: req.ip,
    });

    res.status(201).json({ notice });
  }
);

governanceRouter.post('/notices/:id/acknowledge', async (req, res) => {
  const id = assertValidObjectId(req.params.id, 'notice ID');
  const notice = await Notice.findOneAndUpdate(
    { _id: id, hostelId: req.user.hostelId },
    { $addToSet: { acknowledgedByUserIds: req.user._id } },
    { returnDocument: 'after' }
  );
  if (!notice) throw new AppError('Notice not found.', 404);
  res.json({ notice });
});

// Notifications
governanceRouter.get('/notifications', async (req, res) => {
  const notifications = await Notification.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ notifications });
});

governanceRouter.patch('/notifications/:id/read', async (req, res) => {
  const id = assertValidObjectId(req.params.id, 'notification ID');
  const item = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user._id },
    { read: true },
    { returnDocument: 'after' }
  );
  if (!item) throw new AppError('Notification not found.', 404);
  res.json({ notification: item });
});

// Staff & Role Governance
governanceRouter.get(
  '/staff',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const staff = await Staff.find({ hostelId: req.user.hostelId }).sort({ createdAt: -1 }).lean();
    res.json({ staff });
  }
);

governanceRouter.post(
  '/staff',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = staffSchema.parse(req.body);
    if (req.user.role !== 'SUPER_ADMIN' && data.role === 'SUPER_ADMIN') {
      throw new AppError('Only Super Admin can assign SUPER_ADMIN privileges.', 403, 'PRIVILEGE_ESCALATION_BLOCKED');
    }

    const member = await Staff.create({
      hostelId: req.user.hostelId,
      name: data.name,
      role: data.role,
      phone: data.phone,
      email: data.email,
      assignedBuildings: data.assignedBuildings || [],
      dutyShift: data.dutyShift || 'General',
    });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'STAFF_ADDED',
      module: 'Staff',
      recordId: member._id,
      summary: `Added staff ${member.name} (${member.role})`,
      ip: req.ip,
    });

    res.status(201).json({ staff: member });
  }
);

// Audited role assignment with strict privilege escalation prevention
governanceRouter.patch(
  '/staff/:id/role',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'staff ID');
    const data = staffRoleUpdateSchema.parse(req.body);

    const member = await Staff.findById(id);
    if (!member) throw new AppError('Staff record not found.', 404);
    assertSameHostel(member, req.user);

    if (member.userId && String(member.userId) === String(req.user._id)) {
      throw new AppError('Users cannot modify their own role or privileges.', 403, 'SELF_ESCALATION_BLOCKED');
    }
    if (req.user.role !== 'SUPER_ADMIN' && (data.role === 'SUPER_ADMIN' || member.role === 'SUPER_ADMIN')) {
      throw new AppError('Only Super Admin can modify or grant SUPER_ADMIN role.', 403, 'PRIVILEGE_ESCALATION_BLOCKED');
    }

    const prevRole = member.role;
    member.role = data.role;
    if (data.assignedBuildings) member.assignedBuildings = data.assignedBuildings;
    await member.save();

    if (member.userId) {
      await User.findByIdAndUpdate(member.userId, {
        role: data.role,
        ...(data.assignedBuildings ? { assignedBuildings: data.assignedBuildings } : {}),
      });
      // Force session invalidation on permission change
      await Session.updateMany({ userId: member.userId, revokedAt: null }, { revokedAt: new Date() });
    }

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'ROLE_CHANGED',
      module: 'Staff',
      recordId: member._id,
      summary: `Changed role for ${member.name} from ${prevRole} to ${data.role}`,
      before: { role: prevRole },
      after: { role: data.role },
      ip: req.ip,
    });

    res.json({ staff: member });
  }
);

governanceRouter.patch(
  '/staff/:id/deactivate',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'staff ID');
    const { handoverTo } = staffDeactivateSchema.parse(req.body);
    const member = await Staff.findById(id);
    if (!member) throw new AppError('Staff record not found.', 404);
    assertSameHostel(member, req.user);

    member.active = false;
    member.handoverTo = handoverTo;
    await member.save();

    if (member.userId) {
      await User.findByIdAndUpdate(member.userId, { active: false });
      await Session.updateMany({ userId: member.userId, revokedAt: null }, { revokedAt: new Date() });
    }

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'STAFF_DEACTIVATED',
      module: 'Staff',
      recordId: member._id,
      summary: `Deactivated ${member.name}; handover to ${handoverTo}; sessions ended`,
      ip: req.ip,
    });

    res.json({ staff: member });
  }
);

// Formula-escaped CSV Reports (PRD 5.19)
governanceRouter.get(
  '/reports/export',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'ACCOUNTANT'),
  async (req, res) => {
    const type = String(req.query.type || 'students');
    let csv = '';

    if (type === 'students') {
      const query = { hostelId: req.user.hostelId };
      if (req.user.role === 'WARDEN') query.buildingId = { $in: req.user.assignedBuildings || [] };
      const rows = await Student.find(query).lean();
      csv = buildCsv(
        [
          { key: 'admissionNo', label: 'Admission No' },
          { key: 'name', label: 'Name' },
          { key: 'classCourse', label: 'Class' },
          { key: 'status', label: 'Status' },
          { key: 'consentStatus', label: 'Guardian Consent' },
        ],
        rows
      );
    } else if (type === 'dues') {
      if (!['SUPER_ADMIN', 'HOSTEL_ADMIN', 'ACCOUNTANT'].includes(req.user.role)) {
        throw new AppError('Finance export restricted.', 403, 'FORBIDDEN');
      }
      const rows = await Invoice.find({ hostelId: req.user.hostelId })
        .populate('studentId', 'name admissionNo')
        .lean();
      csv = buildCsv(
        [
          { key: 'invoiceNumber', label: 'Invoice #' },
          { key: 'studentName', label: 'Student' },
          { key: 'status', label: 'Status' },
          { key: 'dueDate', label: 'Due Date' },
          { key: 'balancePaise', label: 'Balance (Paise)' },
        ],
        rows.map((r) => ({
          ...r,
          studentName: r.studentId?.name || '—',
          balancePaise: Math.max(0, r.totalPaise - r.concessionPaise - r.paidPaise),
        }))
      );
    } else if (type === 'complaints') {
      const query = { hostelId: req.user.hostelId };
      if (req.user.role === 'WARDEN') query.buildingId = { $in: req.user.assignedBuildings || [] };
      const rows = await Complaint.find(query).lean();
      csv = buildCsv(
        [
          { key: 'ticketNumber', label: 'Ticket #' },
          { key: 'category', label: 'Category' },
          { key: 'title', label: 'Title' },
          { key: 'priority', label: 'Priority' },
          { key: 'status', label: 'Status' },
        ],
        rows
      );
    } else {
      throw new AppError('Unsupported report type.', 400);
    }

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'REPORT_EXPORTED',
      module: 'Reports',
      recordId: type,
      summary: `Exported ${type} CSV report`,
      ip: req.ip,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="hms-${type}.csv"`);
    res.send(csv);
  }
);

// Audit logs (read-only and tenant-scoped for Super Admin & Hostel Admin)
governanceRouter.get(
  '/audit-logs',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const query = {
      $or: [{ hostelId: req.user.hostelId }, { hostelId: null }],
    };
    if (typeof req.query.module === 'string' && req.query.module && req.query.module !== 'ALL') {
      query.module = req.query.module;
    }
    const logs = await AuditLog.find(query).sort({ timestamp: -1 }).limit(200).lean();
    res.json({ logs });
  }
);

// Support desk
governanceRouter.post('/support', async (req, res) => {
  const data = supportRequestSchema.parse(req.body);
  const item = await SupportRequest.create({
    userId: req.user._id,
    submittedBy: req.user.name,
    subject: data.subject,
    message: data.message,
  });
  res.status(201).json({ supportRequest: item });
});
