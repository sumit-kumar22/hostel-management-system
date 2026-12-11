import mongoose from 'mongoose';

export const USER_ROLES = [
  'SUPER_ADMIN',
  'HOSTEL_ADMIN',
  'WARDEN',
  'ACCOUNTANT',
  'MAINTENANCE',
  'SECURITY',
  'STUDENT',
  'GUARDIAN',
];

const userSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, sparse: true, unique: true },
    phone: { type: String, trim: true },
    identifier: { type: String, required: true, trim: true, unique: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true },
    assignedBuildings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Building' }],
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
    wardStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
    mfaEnabled: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
