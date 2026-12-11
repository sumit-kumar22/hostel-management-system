import mongoose from 'mongoose';
import { maskNationalId } from '../utils/crypto.js';

const guardianSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true },
    relationship: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, default: '' },
    studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
  },
  { timestamps: true }
);

export const STUDENT_STATUSES = [
  'Draft',
  'Submitted',
  'Correction Requested',
  'Approved',
  'Rejected',
  'Active',
  'Checked Out',
];

const studentSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    admissionNo: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    dob: { type: String, required: true }, // YYYY-MM-DD without time per PRD 10.1
    genderCategory: { type: String, enum: ['Boys', 'Girls'], required: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, required: true },
    guardianId: { type: mongoose.Schema.Types.ObjectId, ref: 'Guardian', required: true },
    emergencyContact: { type: String, required: true },
    classCourse: { type: String, required: true },
    academicYear: { type: String, required: true, index: true },
    admissionDate: { type: String, required: true },
    status: { type: String, enum: STUDENT_STATUSES, default: 'Submitted' },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    maskedIdProof: { type: String, default: 'XXXX-XXXX-0000' },
    encryptedIdentityRef: { type: String, default: '', select: false },
    photoUrl: { type: String, default: '' },
    currentGateState: { type: String, enum: ['INSIDE', 'OUTSIDE'], default: 'INSIDE' },
    documentsVerified: { type: Boolean, default: false },
    guardianConsentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consent', default: null },
    consentStatus: { type: String, default: 'Pending' },
    reviewNotes: { type: String, default: '' },
    erasedAt: { type: Date, default: null },
    retentionUntil: { type: String, default: '2030-05-31' },
  },
  { timestamps: true }
);

studentSchema.pre('save', function maskSensitiveIds() {
  if (this.maskedIdProof) {
    this.maskedIdProof = maskNationalId(this.maskedIdProof);
  }
});

const consentSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    guardianId: { type: mongoose.Schema.Types.ObjectId, ref: 'Guardian', required: true },
    purpose: { type: String, required: true },
    status: { type: String, enum: ['Verified', 'Withdrawn'], default: 'Verified' },
    verificationMethod: { type: String, required: true },
    recordedAt: { type: Date, default: Date.now },
    verifiedBy: { type: String, required: true },
    withdrawnAt: { type: Date, default: null },
    withdrawnBy: { type: String, default: null },
    withdrawalReason: { type: String, default: '' },
  },
  { timestamps: true }
);

const documentSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    type: { type: String, required: true },
    fileName: { type: String, required: true },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    sha256: { type: String, default: '' },
    fileData: { type: Buffer, select: false },
    uploadedBy: { type: String, required: true },
    status: { type: String, enum: ['Submitted', 'Verified', 'Rejected'], default: 'Submitted' },
    reviewer: { type: String, default: null },
    retentionUntil: { type: String, default: '2030-05-31' },
  },
  { timestamps: true }
);

export const Guardian = mongoose.model('Guardian', guardianSchema);
export const Student = mongoose.model('Student', studentSchema);
export const Consent = mongoose.model('Consent', consentSchema);
export const DocumentRecord = mongoose.model('Document', documentSchema);
