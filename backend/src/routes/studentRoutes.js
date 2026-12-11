import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation } from '../models/Allocation.js';
import { Bed, Building, Hostel, Room } from '../models/Structure.js';
import { Consent, DocumentRecord, Guardian, Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { generateOpaqueToken, isMinorDob } from '../utils/security.js';
import { admissionSchema, admissionStatusSchema, consentSchema } from '../validators/schemas.js';

export const studentRouter = express.Router();
studentRouter.use(authenticate);

fs.mkdirSync(env.uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, env.uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${generateOpaqueToken(8)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Unsupported file type. Allowed: PDF, JPG, PNG.', 400, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

function buildStudentScopeQuery(user, { academicYear, status, buildingId, search }) {
  const query = { hostelId: user.hostelId };

  if (user.role === 'STUDENT') {
    query._id = user.studentId;
  } else if (user.role === 'GUARDIAN') {
    query._id = { $in: user.wardStudentIds || [] };
  } else if (user.role === 'WARDEN') {
    query.buildingId = { $in: user.assignedBuildings || [] };
  }

  if (academicYear) query.academicYear = academicYear;
  if (status && status !== 'ALL') query.status = status;
  if (buildingId && buildingId !== 'ALL') {
    if (user.role === 'WARDEN') {
      const allowedIds = (user.assignedBuildings || []).map(String);
      if (!allowedIds.includes(String(buildingId))) {
        throw new AppError('Access restricted to your assigned building(s).', 403, 'FORBIDDEN');
      }
    }
    query.buildingId = buildingId;
  }
  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = [{ name: regex }, { admissionNo: regex }, { classCourse: regex }];
  }
  return query;
}

studentRouter.get(
  '/students',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'WARDEN', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = buildStudentScopeQuery(req.user, req.query);
    const students = await Student.find(query).sort({ createdAt: -1 }).lean();
    const studentIds = students.map((s) => s._id);

    const [guardians, allocations] = await Promise.all([
      Guardian.find({ _id: { $in: students.map((s) => s.guardianId) } }).lean(),
      Allocation.find({ studentId: { $in: studentIds }, status: 'Active' }).lean(),
    ]);

    const roomIds = allocations.map((a) => a.roomId);
    const bedIds = allocations.map((a) => a.bedId);
    const [rooms, beds] = await Promise.all([
      Room.find({ _id: { $in: roomIds } }).lean(),
      Bed.find({ _id: { $in: bedIds } }).lean(),
    ]);

    const enriched = students.map((s) => {
      const guardian = guardians.find((g) => String(g._id) === String(s.guardianId));
      const alloc = allocations.find((a) => String(a.studentId) === String(s._id));
      const room = alloc ? rooms.find((r) => String(r._id) === String(alloc.roomId)) : null;
      const bed = alloc ? beds.find((b) => String(b._id) === String(alloc.bedId)) : null;
      return {
        ...s,
        guardianName: guardian?.name || '—',
        guardianPhone: guardian?.phone || '—',
        roomCode: room?.code || 'Unallocated',
        bedCode: bed?.code || '—',
        isMinor: isMinorDob(s.dob),
      };
    });

    res.json({ students: enriched });
  }
);

studentRouter.post(
  '/admissions',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const data = admissionSchema.parse(req.body);
    const hostel = await Hostel.findById(req.user.hostelId);
    if (!hostel) throw new AppError('Hostel not found.', 404);

    const existing = await Student.findOne({ admissionNo: data.admissionNo.toUpperCase() });
    if (existing) {
      throw new AppError(`Admission number ${data.admissionNo} already exists.`, 409, 'DUPLICATE_ADMISSION');
    }

    const building = await Building.findOne({ hostelId: hostel._id, category: data.genderCategory });
    const minor = isMinorDob(data.dob);

    const guardian = await Guardian.create({
      hostelId: hostel._id,
      name: data.guardianName,
      relationship: data.guardianRelationship,
      phone: data.guardianPhone,
      email: data.guardianEmail || '',
      address: data.address,
      studentIds: [],
    });

    const student = await Student.create({
      hostelId: hostel._id,
      admissionNo: data.admissionNo.toUpperCase(),
      name: data.name,
      dob: data.dob,
      genderCategory: data.genderCategory,
      phone: data.phone,
      email: data.email || '',
      address: data.address,
      guardianId: guardian._id,
      emergencyContact: `${data.guardianPhone} (${data.guardianName})`,
      classCourse: data.classCourse,
      academicYear: data.academicYear,
      admissionDate: new Date().toISOString().slice(0, 10),
      status: data.submitNow === false ? 'Draft' : 'Submitted',
      buildingId: building?._id || null,
      maskedIdProof: data.maskedIdProof || 'XXXX-XXXX-0000',
      documentsVerified: false,
      consentStatus: minor ? 'Pending' : 'Not Required (18+)',
    });

    guardian.studentIds.push(student._id);
    await guardian.save();

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'ADMISSION_CREATED',
      module: 'Admissions',
      recordId: student._id,
      summary: `Created admission ${student.admissionNo} for ${student.name}`,
      ip: req.ip,
    });

    res.status(201).json({ student, guardian });
  }
);

studentRouter.patch(
  '/admissions/:id/status',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const { status, notes } = admissionStatusSchema.parse(req.body);
    const student = await Student.findById(req.params.id);
    if (!student) throw new AppError('Student record not found.', 404);

    if (status === 'Active') {
      if (isMinorDob(student.dob) && student.consentStatus !== 'Verified') {
        throw new AppError(
          'DPDP Compliance Block: Minor (under 18) cannot be activated without recorded verifiable guardian consent.',
          400,
          'CONSENT_REQUIRED'
        );
      }
      if (!student.documentsVerified) {
        throw new AppError('Documents must be verified before activating student.', 400, 'DOCUMENTS_UNVERIFIED');
      }
    }

    const prevStatus = student.status;
    student.status = status;
    if (notes !== undefined) student.reviewNotes = notes;
    await student.save();

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'ADMISSION_STATUS_UPDATED',
      module: 'Admissions',
      recordId: student._id,
      summary: `Changed ${student.admissionNo} from ${prevStatus} to ${status}`,
      before: { status: prevStatus },
      after: { status },
      ip: req.ip,
    });

    res.json({ student });
  }
);

studentRouter.post(
  '/admissions/:id/verify-documents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const student = await Student.findById(req.params.id);
    if (!student) throw new AppError('Student record not found.', 404);

    student.documentsVerified = true;
    await student.save();
    await DocumentRecord.updateMany(
      { studentId: student._id, status: 'Submitted' },
      { status: 'Verified', reviewer: req.user.name }
    );

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'DOCUMENTS_VERIFIED',
      module: 'Documents',
      recordId: student._id,
      summary: `Verified admission documents for ${student.name}`,
      ip: req.ip,
    });

    res.json({ student });
  }
);

studentRouter.post(
  '/consents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'GUARDIAN'),
  async (req, res) => {
    const { studentId, method } = consentSchema.parse(req.body);
    const student = await Student.findById(studentId);
    if (!student) throw new AppError('Student not found.', 404);

    if (req.user.role === 'GUARDIAN') {
      const wards = (req.user.wardStudentIds || []).map(String);
      if (!wards.includes(String(student._id))) {
        throw new AppError('You can only record consent for your own ward.', 403, 'FORBIDDEN');
      }
    }

    const consent = await Consent.create({
      hostelId: student.hostelId,
      studentId: student._id,
      guardianId: student.guardianId,
      purpose: 'Hostel residence, DPDP child data processing, and emergency medical care',
      status: 'Verified',
      verificationMethod: method,
      verifiedBy: req.user.name,
    });

    student.guardianConsentId = consent._id;
    student.consentStatus = 'Verified';
    await student.save();

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'GUARDIAN_CONSENT_RECORDED',
      module: 'Consents',
      recordId: consent._id,
      summary: `Recorded verifiable guardian consent for ${student.name}`,
      ip: req.ip,
    });

    res.status(201).json({ consent, student });
  }
);

studentRouter.get(
  '/documents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };

    const docs = await DocumentRecord.find(query).sort({ createdAt: -1 }).lean();
    res.json({ documents: docs });
  }
);

studentRouter.post(
  '/documents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  upload.single('file'),
  async (req, res) => {
    if (!req.file) throw new AppError('File is required.', 400, 'FILE_REQUIRED');

    const targetStudentId =
      req.user.role === 'STUDENT' ? String(req.user.studentId) : req.body.studentId;
    if (!targetStudentId) throw new AppError('studentId is required.', 400);

    if (
      req.user.role === 'GUARDIAN' &&
      !(req.user.wardStudentIds || []).map(String).includes(String(targetStudentId))
    ) {
      fs.unlinkSync(req.file.path);
      throw new AppError('Cannot upload document for another student.', 403, 'FORBIDDEN');
    }

    const doc = await DocumentRecord.create({
      hostelId: req.user.hostelId,
      studentId: targetStudentId,
      type: req.body.type || 'Identity Proof (Masked)',
      fileName: req.file.originalname,
      storageKey: req.file.filename,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedBy: req.user.name,
    });

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'DOCUMENT_UPLOADED',
      module: 'Documents',
      recordId: doc._id,
      summary: `Uploaded ${doc.type}: ${doc.fileName}`,
      ip: req.ip,
    });

    res.status(201).json({ document: doc });
  }
);

studentRouter.get(
  '/documents/:id/download',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const doc = await DocumentRecord.findById(req.params.id);
    if (!doc) throw new AppError('Document not found.', 404);

    if (req.user.role === 'STUDENT' && String(doc.studentId) !== String(req.user.studentId)) {
      throw new AppError('Access denied.', 403, 'FORBIDDEN');
    }
    if (
      req.user.role === 'GUARDIAN' &&
      !(req.user.wardStudentIds || []).map(String).includes(String(doc.studentId))
    ) {
      throw new AppError('Access denied.', 403, 'FORBIDDEN');
    }

    const filePath = path.resolve(env.uploadDir, path.basename(doc.storageKey));
    if (!fs.existsSync(filePath)) {
      throw new AppError('Stored file unavailable.', 404, 'FILE_MISSING');
    }
    res.download(filePath, doc.fileName);
  }
);
