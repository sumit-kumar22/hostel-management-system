import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

// Ephemeral dev/test fallback keys (never accepted when NODE_ENV=production)
const DEV_FALLBACK_ENC_KEY = crypto.createHash('sha256').update('vasatiq-dev-only-enc-key').digest('hex');
const DEV_FALLBACK_FILE_SECRET = 'vasatiq-dev-only-file-signing-secret-32chars';
const DEV_FALLBACK_WEBHOOK_SECRET = 'vasatiq-dev-only-webhook-secret-32chars';

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hms_db',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  cookieSecure: isProd ? true : process.env.COOKIE_SECURE === 'true',
  enforceHttps: process.env.ENFORCE_HTTPS === 'true',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  sessionIdleMinutes: Number(process.env.SESSION_IDLE_MINUTES || 120),
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  allowDevSeed: isProd ? false : process.env.ALLOW_DEV_SEED === 'true',
  dataEncryptionKey: process.env.DATA_ENCRYPTION_KEY || (isProd ? '' : DEV_FALLBACK_ENC_KEY),
  fileTokenSecret: process.env.FILE_TOKEN_SECRET || (isProd ? '' : DEV_FALLBACK_FILE_SECRET),
  webhookSecret: process.env.WEBHOOK_SIGNING_SECRET || (isProd ? '' : DEV_FALLBACK_WEBHOOK_SECRET),
};

export function validateProductionEnv() {
  if (!env.isProd) return;

  const missing = [];
  if (!env.dataEncryptionKey || env.dataEncryptionKey.length < 32) {
    missing.push('DATA_ENCRYPTION_KEY (min 32 chars)');
  }
  if (!env.fileTokenSecret || env.fileTokenSecret.length < 32) {
    missing.push('FILE_TOKEN_SECRET (min 32 chars)');
  }
  if (!env.webhookSecret || env.webhookSecret.length < 32) {
    missing.push('WEBHOOK_SIGNING_SECRET (min 32 chars)');
  }
  if (!process.env.MONGODB_URI || !process.env.MONGODB_URI.includes('@')) {
    missing.push('MONGODB_URI (must include authenticated credentials in production)');
  }
  if (!process.env.CORS_ORIGIN || process.env.CORS_ORIGIN === '*' || process.env.CORS_ORIGIN.includes('localhost')) {
    missing.push('CORS_ORIGIN (must be an explicit HTTPS production origin, never * or localhost)');
  }
  if (process.env.ALLOW_DEV_SEED === 'true') {
    missing.push('ALLOW_DEV_SEED must not be true in production');
  }

  if (missing.length > 0) {
    throw new Error(`Insecure production configuration detected:\n- ${missing.join('\n- ')}`);
  }
}
