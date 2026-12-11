import crypto from 'node:crypto';
import express from 'express';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { Allocation } from '../models/Allocation.js';
import { HealthRecord } from '../models/Health.js';
import { Bed, Building, Hostel, Room } from '../models/Structure.js';
import { Consent, DocumentRecord, Guardian, Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { decryptBuffer, encryptBuffer, encryptField, maskNationalId, signShortLivedToken, verifyShortLivedToken } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertStudentOwnershipScope, assertValidObjectId } from '../utils/scope.js';
import { isMinorDob } from '../utils/security.js';
import { admissionSchema, admissionStatusSchema, consentSchema, consentWithdrawSchema } from '../validators/schemas.js';

export const studentRouter = express.Router();
studentRouter.use(authenticate);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new AppError('Unsupported file type. Allowed: PDF, JPG, PNG.', 400, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

const EICAR_SIGNATURE = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

function detectSafeFileContent(buffer, claimedMime) {
  if (!buffer || buffer.length < 4) {
    throw new AppError('Uploaded file is empty or corrupted.', 400, 'INVALID_FILE_CONTENT');
  }

  // Malware / EICAR / active HTML script polyglot guard
  const sampleText = buffer.subarray(0, Math.min(buffer.length, 65536)).toString('utf8');
  if (sampleText.includes(EICAR_SIGNATURE)) {
    throw new AppError('Upload blocked: malware signature detected.', 400, 'MALWARE_DETECTED');
  }

  const isPdf = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  if (claimedMime === 'application/pdf' && isPdf) {
    if (/\/JavaScript|\/JS\b|<script/i.test(sampleText)) {
      throw new AppError('PDF with active script content is not allowed.', 400, 'UNSAFE_FILE_CONTENT');
    }
    return { ext: '.pdf', verifiedMime: 'application/pdf' };
  }
  if (claimedMime === 'image/jpeg' && isJpg) {
    if (/<script|<html/i.test(sampleText)) {
      throw new AppError('Polyglot script content detected in image.', 400, 'UNSAFE_FILE_CONTENT');
    }
    return { ext: '.jpg', verifiedMime: 'image/jpeg' };
  }
  if (claimedMime === 'image/png' && isPng) {
    if (/<script|<html/i.test(sampleText)) {
      throw new AppError('Polyglot script content detected in image.', 400, 'UNSAFE_FILE_CONTENT');
    }
    return { ext: '.png', verifiedMime: 'image/png' };
  }

  throw new AppError('File signature does not match declared MIME type.', 400, 'FILE_SIGNATURE_MISMATCH');
}

function buildStudentScopeQuery(user, { academicYear, status, buildingId, search }) {
  const query = { hostelId: user.hostelId };

  if (user.role === 'STUDENT') {
    query._id = user.studentId;
  } else if (user.role === 'GUARDIAN') {
    query._id = { $in: user.wardStudentIds || [] };
  } else if (user.role === 'WARDEN') {
    query.buildingId = { $in: user.assignedBuildings || [] };
  }

  if (typeof academicYear === 'string' && academicYear) query.academicYear = academicYear;
  if (typeof status === 'string' && status && status !== 'ALL') query.status = status;
  if (typeof buildingId === 'string' && buildingId && buildingId !== 'ALL') {
    assertValidObjectId(buildingId, 'building ID');
    if (user.role === 'WARDEN') {
      const allowedIds = (user.assignedBuildings || []).map(String);
      if (!allowedIds.includes(String(buildingId))) {
        throw new AppError('Access restricted to your assigned building(s).', 403, 'FORBIDDEN');
      }
    }
    query.buildingId = buildingId;
  }
  if (typeof search === 'string' && search.trim()) {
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
      Guardian.find({ _id: { $in: students.map((s) => s.guardianId) }, hostelId: req.user.hostelId }).lean(),
      Allocation.find({ studentId: { $in: studentIds }, hostelId: req.user.hostelId, status: 'Active' }).lean(),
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

    // Explicitly reject raw unmasked 12-digit Aadhaar (PRD 13.1 & DPDP data minimization)
    if (data.maskedIdProof && /^\d{12}$/.test(data.maskedIdProof.replace(/\s+/g, ''))) {
      throw new AppError(
        'Do not submit full 12-digit Aadhaar numbers. Provide only masked last-4 format (XXXX-XXXX-1234).',
        400,
        'UNMASKED_ID_REJECTED'
      );
    }

    const existing = await Student.findOne({ admissionNo: data.admissionNo.toUpperCase() });
    if (existing) {
      throw new AppError(`Admission number ${data.admissionNo} already exists.`, 409, 'DUPLICATE_ADMISSION');
    }

    const building = await Building.findOne({ hostelId: hostel._id, category: data.genderCategory });
    const minor = isMinorDob(data.dob);
    const maskedId = maskNationalId(data.maskedIdProof || 'XXXX-XXXX-0000');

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
      maskedIdProof: maskedId,
      encryptedIdentityRef: encryptField(maskedId),
      documentsVerified: false,
      consentStatus: minor ? 'Pending' : 'Not Required (18+)',
    });

    guardian.studentIds.push(student._id);
    await guardian.save();

    await recordAudit({
      hostelId: hostel._id,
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
    const id = assertValidObjectId(req.params.id, 'student ID');
    const { status, notes } = admissionStatusSchema.parse(req.body);
    const student = await Student.findById(id);
    if (!student) throw new AppError('Student record not found.', 404);
    assertSameHostel(student, req.user);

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
      hostelId: req.user.hostelId,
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
    const id = assertValidObjectId(req.params.id, 'student ID');
    const student = await Student.findById(id);
    if (!student) throw new AppError('Student record not found.', 404);
    assertSameHostel(student, req.user);

    student.documentsVerified = true;
    await student.save();
    await DocumentRecord.updateMany(
      { studentId: student._id, hostelId: req.user.hostelId, status: 'Submitted' },
      { status: 'Verified', reviewer: req.user.name }
    );

    await recordAudit({
      hostelId: req.user.hostelId,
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
    assertSameHostel(student, req.user);
    assertStudentOwnershipScope(student._id, req.user, 'You can only record consent for your own ward.');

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
      hostelId: student.hostelId,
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

// DPDP Act 2023: Guardian consent withdrawal
studentRouter.post(
  '/consents/:id/withdraw',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'GUARDIAN'),
  async (req, res) => {
    const consentId = assertValidObjectId(req.params.id, 'consent ID');
    const { reason } = consentWithdrawSchema.parse(req.body);
    const consent = await Consent.findById(consentId);
    if (!consent) throw new AppError('Consent record not found.', 404);
    assertSameHostel(consent, req.user);
    assertStudentOwnershipScope(consent.studentId, req.user, 'You can only withdraw consent for your own ward.');

    consent.status = 'Withdrawn';
    consent.withdrawnAt = new Date();
    consent.withdrawnBy = req.user.name;
    consent.withdrawalReason = reason;
    await consent.save();

    const student = await Student.findByIdAndUpdate(
      consent.studentId,
      { consentStatus: 'Withdrawn' },
      { returnDocument: 'after' }
    );

    await recordAudit({
      hostelId: consent.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'CONSENT_WITHDRAWN',
      module: 'Consents',
      recordId: consent._id,
      summary: `Guardian consent withdrawn for student ${student?.admissionNo || consent.studentId}: ${reason}`,
      ip: req.ip,
    });

    res.json({ consent, student });
  }
);

// DPDP data erasure / anonymization while retaining financial audit references
studentRouter.post(
  '/students/:id/erasure',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'student ID');
    const student = await Student.findById(id);
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    const activeAlloc = await Allocation.findOne({ studentId: student._id, status: 'Active' });
    if (activeAlloc) {
      throw new AppError('Complete student check-out before executing data erasure.', 409, 'ACTIVE_ALLOCATION_EXISTS');
    }

    student.name = `Erased Resident (${student.admissionNo})`;
    student.phone = '0000000000';
    student.email = '';
    student.address = '[ERASED PER DPDP REQUEST]';
    student.emergencyContact = '[ERASED]';
    student.maskedIdProof = 'XXXX-XXXX-0000';
    student.encryptedIdentityRef = '';
    student.photoUrl = '';
    student.erasedAt = new Date();
    await student.save();

    await HealthRecord.deleteMany({ studentId: student._id, hostelId: student.hostelId });

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'DATA_ERASURE_COMPLETED',
      module: 'Privacy',
      recordId: student.admissionNo,
      summary: `Executed DPDP erasure/anonymization for ${student.admissionNo}`,
      ip: req.ip,
    });

    res.json({ ok: true, student });
  }
);

studentRouter.get(
  '/documents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    if (req.user.role === 'GUARDIAN') query.studentId = { $in: userWardIds(req.user) };

    const docs = await DocumentRecord.find(query).sort({ createdAt: -1 }).lean();
    res.json({ documents: docs });
  }
);

function userWardIds(user) {
  return user.wardStudentIds || [];
}

studentRouter.post(
  '/documents',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  upload.single('file'),
  async (req, res) => {
    if (!req.file) throw new AppError('File is required.', 400, 'FILE_REQUIRED');

    const { ext, verifiedMime } = detectSafeFileContent(req.file.buffer, req.file.mimetype);

    const targetStudentId =
      req.user.role === 'STUDENT' ? String(req.user.studentId) : req.body.studentId;
    const validStudentId = assertValidObjectId(targetStudentId, 'studentId');
    assertStudentOwnershipScope(validStudentId, req.user, 'Cannot upload document for another student.');

    const student = await Student.findById(validStudentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    const allowedDocTypes = [
      'Identity Proof (Masked)',
      'Admission Form',
      'Guardian Consent Form',
      'Medical Certificate',
      'Student Photo',
      'Other',
    ];
    const requestedType = String(req.body.type || 'Identity Proof (Masked)').trim();
    const docType = allowedDocTypes.includes(requestedType) ? requestedType : 'Other';

    const randomKey = `${crypto.randomUUID()}${ext}`;
    const encryptedFileBuffer = encryptBuffer(req.file.buffer);
    const fileSha = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    const cleanFileName = path.basename(req.file.originalname).replace(/[^\w.\-() ]+/g, '_').slice(0, 120);

    const doc = await DocumentRecord.create({
      hostelId: req.user.hostelId,
      studentId: student._id,
      type: docType,
      fileName: cleanFileName || `document${ext}`,
      storageKey: randomKey,
      mimeType: verifiedMime,
      sizeBytes: req.file.size,
      sha256: fileSha,
      fileData: encryptedFileBuffer,
      uploadedBy: req.user.name,
    });

    const safeDoc = doc.toObject();
    delete safeDoc.fileData;

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'DOCUMENT_UPLOADED',
      module: 'Documents',
      recordId: doc._id,
      summary: `Uploaded ${doc.type}: ${doc.fileName} (sha256:${fileSha.slice(0, 12)})`,
      ip: req.ip,
    });

    res.status(201).json({ document: safeDoc });
  }
);

studentRouter.get(
  '/documents/:id/download-link',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'document ID');
    const doc = await DocumentRecord.findById(id).lean();
    if (!doc) throw new AppError('Document not found.', 404);
    assertSameHostel(doc, req.user);
    assertStudentOwnershipScope(doc.studentId, req.user, 'Access denied.');

    const token = signShortLivedToken(
      {
        docId: String(doc._id),
        userId: String(req.user._id),
        hostelId: String(req.user.hostelId),
      },
      env.fileTokenSecret,
      120
    );

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'DOCUMENT_LINK_ISSUED',
      module: 'Documents',
      recordId: doc._id,
      summary: `Issued 120s signed download token for ${doc.fileName}`,
      ip: req.ip,
    });

    res.json({
      downloadUrl: `/api/v1/documents/${doc._id}/download?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 120,
    });
  }
);

studentRouter.get(
  '/documents/:id/download',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'document ID');
    const doc = await DocumentRecord.findById(id).select('+fileData');
    if (!doc) throw new AppError('Document not found.', 404);
    assertSameHostel(doc, req.user);
    assertStudentOwnershipScope(doc.studentId, req.user, 'Access denied.');

    if (req.query.token) {
      const verified = verifyShortLivedToken(String(req.query.token), env.fileTokenSecret);
      if (
        !verified ||
        verified.docId !== String(doc._id) ||
        verified.userId !== String(req.user._id) ||
        verified.hostelId !== String(req.user.hostelId)
      ) {
        throw new AppError('Signed download link is invalid or expired.', 403, 'INVALID_DOWNLOAD_TOKEN');
      }
    }

    if (!doc.fileData || !Buffer.isBuffer(doc.fileData)) {
      throw new AppError('Stored file unavailable.', 404, 'FILE_MISSING');
    }

    const fileBuffer = decryptBuffer(doc.fileData);

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'DOCUMENT_DOWNLOADED',
      module: 'Documents',
      recordId: doc._id,
      summary: `Downloaded private document ${doc.fileName}`,
      ip: req.ip,
    });

    const downloadName = String(doc.fileName || 'document').replace(/[\r\n"]/g, '_');
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(fileBuffer);
  }
);
