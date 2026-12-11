import mongoose from 'mongoose';

const allocationSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    bedId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed', required: true },
    academicYear: { type: String, required: true },
    startDate: { type: String, required: true },
    endDate: { type: String, default: null },
    status: { type: String, enum: ['Active', 'Closed', 'Checked Out'], default: 'Active' },
    checkedInAt: { type: Date, default: Date.now },
    checkInChecklist: {
      idVerified: { type: Boolean, default: true },
      consentVerified: { type: Boolean, default: true },
      depositPaid: { type: Boolean, default: true },
      keysHandedOver: { type: Boolean, default: true },
      roomConditionNotes: { type: String, default: '' },
    },
    checkOutDetails: {
      checkedOutAt: { type: Date, default: null },
      inspectionNotes: { type: String, default: '' },
      depositRefundPaise: { type: Number, default: 0 },
      processedBy: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

// PRD Section 10.1: Partial unique indexes prevent double-allocated beds or students
allocationSchema.index(
  { bedId: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);
allocationSchema.index(
  { studentId: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);

const transferRequestSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    fromBedId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed', required: true },
    requestedBedId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bed', required: true },
    reason: { type: String, required: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending' },
    reviewedBy: { type: String, default: null },
    decisionNotes: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Allocation = mongoose.model('Allocation', allocationSchema);
export const TransferRequest = mongoose.model('TransferRequest', transferRequestSchema);
