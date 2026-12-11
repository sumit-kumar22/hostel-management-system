import { AuditLog } from '../models/AuditLog.js';

export async function recordAudit({
  actor,
  actorUserId = null,
  action,
  module,
  recordId,
  summary,
  before = null,
  after = null,
  ip = 'unknown',
  session = null,
}) {
  const doc = {
    actor,
    actorUserId,
    action,
    module,
    recordId: String(recordId),
    summary,
    before,
    after,
    ip,
    timestamp: new Date(),
  };
  if (session) {
    await AuditLog.create([doc], { session });
  } else {
    await AuditLog.create(doc);
  }
}
