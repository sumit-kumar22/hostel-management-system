import mongoose from 'mongoose';

export const USER_ROLES = [
  'SUPER_ADMIN',
  'HOSTEL_ADMIN',
  'WARDEN',
  'SAFEGUARDING',
  'ACCOUNTANT',
  'MAINTENANCE',
  'SECURITY',
  'MEDICAL',
  'STUDENT',
  'GUARDIAN',
];

export const MFA_MANDATORY_ROLES = ['SUPER_ADMIN', 'HOSTEL_ADMIN', 'ACCOUNTANT'];

const userSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    phone: { type: String, trim: true },
    identifier: { type: String, required: true, trim: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true },
    assignedBuildings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Building' }],
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
    wardStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String, default: null, select: false },
    mfaPendingSecret: { type: String, default: null, select: false },
    mfaChallengeHash: { type: String, default: null, select: false },
    mfaChallengeExpiresAt: { type: Date, default: null, select: false },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    active: { type: Boolean, default: true },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpiresAt: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
