import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { env } from '../config/env.js';

/**
 * Creates an AES-256-GCM encrypted & gzipped backup payload with SHA-256 integrity hash
 * for restore verification tests (Checklist #8).
 */
export function createEncryptedBackup(collectionsMap, encryptionKey = env.dataEncryptionKey) {
  const key = crypto.createHash('sha256').update(String(encryptionKey)).digest();
  const payload = JSON.stringify({
    version: '1.0',
    exportedAt: new Date().toISOString(),
    collections: collectionsMap,
  });
  const compressed = zlib.gzipSync(Buffer.from(payload, 'utf8'));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = Buffer.concat([iv, tag, encrypted]);
  const sha256 = crypto.createHash('sha256').update(envelope).digest('hex');
  return { envelope, sha256 };
}

export function verifyAndDecryptBackup(envelope, expectedSha256, encryptionKey = env.dataEncryptionKey) {
  const actualSha = crypto.createHash('sha256').update(envelope).digest('hex');
  if (expectedSha256 && actualSha !== expectedSha256) {
    throw new Error('Backup integrity verification failed (SHA-256 mismatch).');
  }
  const key = crypto.createHash('sha256').update(String(encryptionKey)).digest();
  const iv = envelope.subarray(0, 12);
  const tag = envelope.subarray(12, 28);
  const ciphertext = envelope.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const json = zlib.gunzipSync(compressed).toString('utf8');
  return JSON.parse(json);
}
