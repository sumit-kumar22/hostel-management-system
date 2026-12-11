import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', default: null, index: true },
    actor: { type: String, required: true },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    recordId: { type: String, required: true },
    summary: { type: String, required: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    ip: { type: String, default: 'unknown' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { versionKey: false }
);

// Strictly append-only: block all update/delete Mongoose hooks
auditLogSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'findByIdAndUpdate',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
    'findByIdAndDelete',
  ],
  function () {
    throw new Error('Audit logs are append-only and cannot be modified or deleted.');
  }
);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
