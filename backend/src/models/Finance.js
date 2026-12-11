import mongoose from 'mongoose';

const feeStructureSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    academicYear: { type: String, required: true },
    hostelFeePaise: { type: Number, required: true, min: 0 },
    messFeePaise: { type: Number, required: true, min: 0 },
    depositPaise: { type: Number, required: true, min: 0 },
    utilitiesPaise: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    academicYear: { type: String, required: true },
    category: { type: String, required: true },
    description: { type: String, required: true },
    totalPaise: { type: Number, required: true, min: 1 },
    concessionPaise: { type: Number, default: 0, min: 0 },
    paidPaise: { type: Number, default: 0, min: 0 },
    dueDate: { type: String, required: true },
    status: {
      type: String,
      enum: ['Draft', 'Issued', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled'],
      default: 'Issued',
    },
    issuedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const paymentSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    amountPaise: { type: Number, required: true, min: 1 },
    mode: { type: String, required: true },
    referenceNo: { type: String, required: true, trim: true },
    gatewayRef: { type: String, sparse: true, unique: true },
    status: {
      type: String,
      enum: ['Initiated', 'Under Verification', 'Successful', 'Failed', 'Reversed'],
      default: 'Successful',
    },
    paidAt: { type: Date, default: Date.now },
    recordedBy: { type: String, required: true },
    receiptNumber: { type: String, required: true },
  },
  { timestamps: true }
);

const receiptSchema = new mongoose.Schema(
  {
    receiptNumber: { type: String, required: true, unique: true },
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    issuedAt: { type: Date, default: Date.now },
    issuedBy: { type: String, required: true },
    status: { type: String, enum: ['Valid', 'Reversed'], default: 'Valid' },
    adjustmentNote: { type: String, default: null },
  },
  { timestamps: true }
);

// Prevent destructive edits/deletions on immutable receipts at query level
receiptSchema.pre(
  ['deleteOne', 'deleteMany', 'findOneAndDelete', 'findByIdAndDelete', 'updateOne', 'updateMany', 'findOneAndUpdate', 'findByIdAndUpdate'],
  function () {
    throw new Error('Receipts are immutable and cannot be edited or deleted.');
  }
);

const refundSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true },
    status: { type: String, enum: ['Requested', 'Approved', 'Processed', 'Rejected'], default: 'Requested' },
    approvedBy: { type: String, default: null },
  },
  { timestamps: true }
);

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

export async function getNextSequence(counterKey, session = null) {
  const doc = await Counter.findOneAndUpdate(
    { _id: counterKey },
    { $inc: { seq: 1 } },
    { returnDocument: 'after', upsert: true, session }
  );
  return doc.seq;
}

export const FeeStructure = mongoose.model('FeeStructure', feeStructureSchema);
export const Invoice = mongoose.model('Invoice', invoiceSchema);
export const Payment = mongoose.model('Payment', paymentSchema);
export const Receipt = mongoose.model('Receipt', receiptSchema);
export const Refund = mongoose.model('Refund', refundSchema);
export const Counter = mongoose.model('Counter', counterSchema);
