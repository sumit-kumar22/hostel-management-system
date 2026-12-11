import express from 'express';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { HealthRecord } from '../models/Health.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { decryptField, encryptField } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertStudentOwnershipScope, assertValidObjectId, assertWardenBuildingScope } from '../utils/scope.js';
import { healthRecordSchema } from '../validators/schemas.js';

export const healthRouter = express.Router();
healthRouter.use(authenticate);

function serializeFullHealthRecord(doc) {
  return {
    id: doc._id,
    studentId: doc.studentId,
    bloodGroup: doc.bloodGroup,
    allergies: decryptField(doc.allergiesEnc),
    conditions: decryptField(doc.conditionsEnc),
    medications: decryptField(doc.medicationsEnc),
    doctorContact: decryptField(doc.doctorContactEnc),
    clinicalNotes: decryptField(doc.clinicalNotesEnc),
    guardianConsentId: doc.guardianConsentId,
    updatedBy: doc.updatedBy,
    retentionUntil: doc.retentionUntil,
    updatedAt: doc.updatedAt,
  };
}

// PRD 4.1 & 5.14: Full health records strictly limited to MEDICAL, STUDENT (own), and GUARDIAN (own ward)
healthRouter.get(
  '/:studentId',
  requireRoles('MEDICAL', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const studentId = assertValidObjectId(req.params.studentId, 'student ID');
    const student = await Student.findById(studentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);
    assertStudentOwnershipScope(student._id, req.user, 'You can only view your own or ward health record.');

    const record = await HealthRecord.findOne({ studentId: student._id, hostelId: req.user.hostelId }).lean();
    const payload = record ? serializeFullHealthRecord(record) : null;

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'HEALTH_RECORD_VIEWED',
      module: 'Health',
      recordId: student._id,
      summary: `Accessed full health record for student ${student.admissionNo}`,
      ip: req.ip,
    });

    res.json({ healthRecord: payload });
  }
);

// Emergency summary only (allergies, critical conditions, emergency contact) for Warden / Medical / Student / Guardian
healthRouter.get(
  '/:studentId/emergency-summary',
  requireRoles('MEDICAL', 'WARDEN', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const studentId = assertValidObjectId(req.params.studentId, 'student ID');
    const student = await Student.findById(studentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);
    assertWardenBuildingScope(student.buildingId, req.user, 'Access restricted to your assigned building(s).');
    assertStudentOwnershipScope(student._id, req.user, 'Access denied.');

    const record = await HealthRecord.findOne({ studentId: student._id, hostelId: req.user.hostelId }).lean();

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'HEALTH_EMERGENCY_SUMMARY_VIEWED',
      module: 'Health',
      recordId: student._id,
      summary: `Viewed emergency medical summary for ${student.admissionNo}`,
      ip: req.ip,
    });

    res.json({
      emergencySummary: {
        studentId: student._id,
        studentName: student.name,
        bloodGroup: record?.bloodGroup || 'Unknown',
        allergies: record ? decryptField(record.allergiesEnc) : '',
        conditions: record ? decryptField(record.conditionsEnc) : '',
        emergencyContact: student.emergencyContact,
      },
    });
  }
);

// Only MEDICAL staff may create or update clinical health records
healthRouter.put(
  '/:studentId',
  requireRoles('MEDICAL'),
  async (req, res) => {
    const studentId = assertValidObjectId(req.params.studentId, 'student ID');
    const data = healthRecordSchema.parse(req.body);
    const student = await Student.findById(studentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    const existing = await HealthRecord.findOne({ studentId: student._id, hostelId: req.user.hostelId });
    const updateDoc = {
      hostelId: req.user.hostelId,
      studentId: student._id,
      bloodGroup: data.bloodGroup ?? existing?.bloodGroup ?? 'Unknown',
      allergiesEnc: data.allergies !== undefined ? encryptField(data.allergies) : (existing?.allergiesEnc || ''),
      conditionsEnc: data.conditions !== undefined ? encryptField(data.conditions) : (existing?.conditionsEnc || ''),
      medicationsEnc: data.medications !== undefined ? encryptField(data.medications) : (existing?.medicationsEnc || ''),
      doctorContactEnc: data.doctorContact !== undefined ? encryptField(data.doctorContact) : (existing?.doctorContactEnc || ''),
      clinicalNotesEnc: data.clinicalNotes !== undefined ? encryptField(data.clinicalNotes) : (existing?.clinicalNotesEnc || ''),
      guardianConsentId: student.guardianConsentId || null,
      updatedBy: req.user.name,
    };

    const saved = await HealthRecord.findOneAndUpdate(
      { studentId: student._id, hostelId: req.user.hostelId },
      { $set: updateDoc },
      { upsert: true, returnDocument: 'after' }
    ).lean();

    await recordAudit({
      hostelId: req.user.hostelId,
      actor: `${req.user.name} (${req.user.role})`,
      actorUserId: req.user._id,
      action: 'HEALTH_RECORD_UPDATED',
      module: 'Health',
      recordId: student._id,
      summary: `Updated encrypted health record for ${student.admissionNo}`,
      ip: req.ip,
    });

    res.json({ healthRecord: serializeFullHealthRecord(saved) });
  }
);
