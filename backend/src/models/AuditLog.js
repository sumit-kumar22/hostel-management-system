import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actor: { type: String, required: true },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true },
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

// Prevent updates/deletes on append-only audit logs via Mongoose hooks
auditLogSchema.pre(['updateOne', 'findOneAndUpdate', 'deleteOne', 'deleteMany'], function () {
  throw new Error('Audit logs are append-only and cannot be modified or deleted.');
});

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
