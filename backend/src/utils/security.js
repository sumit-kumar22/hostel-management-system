import crypto from 'node:crypto';
import argon2 from 'argon2';

/**
 * PRD Section 5.1: Argon2id (minimum 19 MiB memory = 19456 KiB, 2 iterations, parallelism 1).
 */
export async function hashPassword(plainPassword) {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hash, plainPassword) {
  if (!hash || !plainPassword) return false;
  return argon2.verify(hash, plainPassword);
}

export function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

export function isMinorDob(dobStr, refDate = new Date()) {
  if (!dobStr) return false;
  const dob = new Date(dobStr);
  if (Number.isNaN(dob.getTime())) return false;
  let age = refDate.getUTCFullYear() - dob.getUTCFullYear();
  const m = refDate.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && refDate.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age < 18;
}

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsv(headers, rows) {
  const head = headers.map((h) => escapeCsvCell(h.label)).join(',');
  const body = rows.map((r) => headers.map((h) => escapeCsvCell(r[h.key])).join(','));
  return [head, ...body].join('\r\n');
}
