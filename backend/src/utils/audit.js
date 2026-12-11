import { AuditLog } from '../models/AuditLog.js';

const SENSITIVE_KEY_PATTERN = /(password|passcode|token|secret|csrf|mfa|hash|cookie|authorization)/i;

export function sanitizeAuditPayload(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeAuditPayload);
  if (typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = sanitizeAuditPayload(v);
      }
    }
    return clean;
  }
  return value;
}

export async function recordAudit({
  hostelId = null,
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
    hostelId,
    actor: String(actor || 'System'),
    actorUserId,
    action,
    module,
    recordId: String(recordId),
    summary: String(summary || ''),
    before: sanitizeAuditPayload(before),
    after: sanitizeAuditPayload(after),
    ip,
    timestamp: new Date(),
  };
  if (session) {
    await AuditLog.create([doc], { session });
  } else {
    await AuditLog.create(doc);
  }
}
