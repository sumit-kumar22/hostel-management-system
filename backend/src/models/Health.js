import mongoose from 'mongoose';

/**
 * Health & Emergency Medical Record model (PRD Section 5.14 & 13.1).
 * Sensitive clinical fields (allergiesEnc, conditionsEnc, medicationsEnc, doctorContactEnc, clinicalNotesEnc)
 * are stored AES-256-GCM encrypted at rest and decrypted only inside authorized API handlers.
 */
const healthRecordSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, unique: true },
    bloodGroup: { type: String, default: 'Unknown', trim: true, maxlength: 16 },
    allergiesEnc: { type: String, default: '' },
    conditionsEnc: { type: String, default: '' },
    medicationsEnc: { type: String, default: '' },
    doctorContactEnc: { type: String, default: '' },
    clinicalNotesEnc: { type: String, default: '' },
    guardianConsentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consent', default: null },
    updatedBy: { type: String, required: true },
    retentionUntil: { type: String, default: '2030-05-31' },
  },
  { timestamps: true }
);

export const HealthRecord = mongoose.model('HealthRecord', healthRecordSchema);
