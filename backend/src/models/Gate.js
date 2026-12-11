import mongoose from 'mongoose';

export const CARD_STATUSES = ['Active', 'Blocked', 'Lost', 'Replaced', 'Expired'];

const studentIdCardSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    hostelUniqueId: { type: String, required: true, uppercase: true, trim: true },
    cardNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    photoUrl: { type: String, default: '' },
    academicYear: { type: String, required: true },
    issueDate: { type: String, required: true },
    expiryDate: { type: String, required: true },
    status: { type: String, enum: CARD_STATUSES, default: 'Active', index: true },
    blockReason: { type: String, default: '' },
    blockedBy: { type: String, default: null },
    blockedAt: { type: Date, default: null },
    replacementRequested: { type: Boolean, default: false },
    replacementRequestReason: { type: String, default: '' },
    issuedBy: { type: String, required: true },
  },
  { timestamps: true }
);

// Ensure at most one Active ID card per student at a time
studentIdCardSchema.index(
  { studentId: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);

const qrVerificationTokenSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    cardId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentIDCard', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    // Opaque random identifier (zero PII) used to render QR image for authorized owner/admin
    qrToken: { type: String, required: true },
    status: { type: String, enum: ['Active', 'Revoked', 'Expired'], default: 'Active', index: true },
    issuedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: null },
  },
  { timestamps: true }
);

qrVerificationTokenSchema.index(
  { cardId: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);

const cardReplacementHistorySchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    oldCardId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentIDCard', default: null },
    newCardId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentIDCard', default: null },
    action: {
      type: String,
      enum: ['Issued', 'Blocked', 'Replaced Lost', 'QR Regenerated', 'Replacement Requested'],
      required: true,
    },
    reason: { type: String, default: '' },
    performedBy: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const gateEventSchema = new mongoose.Schema(
  {
    gateEventId: { type: String, required: true, unique: true },
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null, index: true },
    cardId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentIDCard', default: null },
    eventType: { type: String, enum: ['ENTRY', 'EXIT', 'SCAN_DENIED'], required: true, index: true },
    verificationStatus: { type: String, enum: ['GRANTED', 'DENIED'], required: true },
    denialReason: { type: String, default: null },
    gateLocation: { type: String, default: 'Main Hostel Gate' },
    guardId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    guardName: { type: String, required: true },
    isCorrection: { type: Boolean, default: false },
    correctionReason: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export const StudentIDCard = mongoose.model('StudentIDCard', studentIdCardSchema);
export const QRVerificationToken = mongoose.model('QRVerificationToken', qrVerificationTokenSchema);
export const CardReplacementHistory = mongoose.model('CardReplacementHistory', cardReplacementHistorySchema);
export const GateEvent = mongoose.model('GateEvent', gateEventSchema);
