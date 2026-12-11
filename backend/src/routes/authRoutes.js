import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate, CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { Session } from '../models/Session.js';
import { MFA_MANDATORY_ROLES, User } from '../models/User.js';
import { recordAudit } from '../utils/audit.js';
import { buildOtpAuthUri, decryptField, encryptField, generateTotpSecret, verifyTotpCode } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { generateOpaqueToken, hashPassword, sha256, verifyPassword } from '../utils/security.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaConfirmSchema,
  mfaVerifySchema,
  resetPasswordSchema,
} from '../validators/schemas.js';

export const authRouter = express.Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: () => ((process.env.NODE_ENV || env.nodeEnv) === 'test' ? 1000 : 25),
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
      details: [],
    },
  },
});

function setAuthCookies(res, rawSessionToken, csrfToken) {
  const maxAgeMs = env.sessionTtlHours * 3600 * 1000;
  res.cookie(SESSION_COOKIE_NAME, rawSessionToken, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.isProd ? 'strict' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.isProd ? 'strict' : 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
}

function hashUserAgent(req) {
  return crypto.createHash('sha256').update(String(req.get('user-agent') || 'unknown')).digest('hex').slice(0, 24);
}

async function createSessionForUser(user, req, res, rotatedFromId = null) {
  const rawToken = generateOpaqueToken(32);
  const csrfToken = generateOpaqueToken(16);
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 3600 * 1000);

  await Session.create({
    userId: user._id,
    tokenHash: sha256(rawToken),
    expiresAt,
    lastActivityAt: new Date(),
    rotatedFrom: rotatedFromId,
    userAgentHash: hashUserAgent(req),
    ip: req.ip,
  });

  setAuthCookies(res, rawToken, csrfToken);
  return csrfToken;
}

function sanitizeUser(user) {
  return {
    id: user._id,
    hostelId: user.hostelId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    identifier: user.identifier,
    role: user.role,
    assignedBuildings: user.assignedBuildings,
    studentId: user.studentId,
    wardStudentIds: user.wardStudentIds,
    mfaEnabled: Boolean(user.mfaEnabled),
    active: Boolean(user.active),
  };
}

authRouter.post('/login', authLimiter, async (req, res) => {
  const { identifier, password, otp } = loginSchema.parse(req.body);
  const clean = identifier.toLowerCase();

  const user = await User.findOne({
    $or: [
      { email: clean },
      { identifier },
      { identifier: clean },
      { phone: identifier },
    ],
  }).select('+passwordHash +mfaSecret +failedLoginAttempts +lockUntil');

  // Generic error message per PRD Section 5.1 & ASVS 2.2
  if (!user || !user.active) {
    await recordAudit({
      actor: clean,
      action: 'LOGIN_FAILED',
      module: 'Auth',
      recordId: clean,
      summary: 'Failed login for unknown or inactive account',
      ip: req.ip,
    });
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    await recordAudit({
      hostelId: user.hostelId,
      actor: `${user.name} (${user.role})`,
      actorUserId: user._id,
      action: 'LOGIN_BLOCKED_LOCKED',
      module: 'Auth',
      recordId: user._id,
      summary: 'Login blocked due to temporary account lockout',
      ip: req.ip,
    });
    throw new AppError('Invalid credentials or account temporarily locked. Try again later.', 429, 'ACCOUNT_LOCKED');
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    const attempts = (user.failedLoginAttempts || 0) + 1;
    user.failedLoginAttempts = attempts;
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
    }
    await user.save();

    await recordAudit({
      hostelId: user.hostelId,
      actor: `${user.name} (${user.role})`,
      actorUserId: user._id,
      action: attempts >= MAX_FAILED_ATTEMPTS ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
      module: 'Auth',
      recordId: user._id,
      summary: `Failed password attempt (${attempts}/${MAX_FAILED_ATTEMPTS})`,
      ip: req.ip,
    });
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  // Clear brute-force counter after successful password verification
  if (user.failedLoginAttempts > 0 || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
  }

  // Production guard: Admin / Accountant must enroll MFA before normal login
  if (env.isProd && MFA_MANDATORY_ROLES.includes(user.role) && !user.mfaSecret) {
    await user.save();
    throw new AppError(
      'MFA enrollment is mandatory for Admin and Accountant accounts before production access.',
      403,
      'MFA_SETUP_REQUIRED'
    );
  }

  // When TOTP MFA secret is enrolled, require second factor
  if (user.mfaEnabled && user.mfaSecret) {
    const secret = decryptField(user.mfaSecret);
    if (otp) {
      if (!verifyTotpCode(secret, otp)) {
        await user.save();
        await recordAudit({
          hostelId: user.hostelId,
          actor: `${user.name} (${user.role})`,
          actorUserId: user._id,
          action: 'MFA_FAILED',
          module: 'Auth',
          recordId: user._id,
          summary: 'Invalid TOTP code supplied during login',
          ip: req.ip,
        });
        throw new AppError('Invalid MFA verification code.', 401, 'INVALID_MFA');
      }
    } else {
      const challengeToken = generateOpaqueToken(24);
      user.mfaChallengeHash = sha256(challengeToken);
      user.mfaChallengeExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await user.save();
      return res.status(200).json({
        mfaRequired: true,
        challengeToken,
        message: 'Two-factor authentication code required.',
      });
    }
  } else {
    await user.save();
  }

  const csrfToken = await createSessionForUser(user, req, res);

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'LOGIN',
    module: 'Auth',
    recordId: user._id,
    summary: 'User authenticated via server-side session',
    ip: req.ip,
  });

  return res.json({ user: sanitizeUser(user), csrfToken });
});

authRouter.post('/mfa/verify', authLimiter, async (req, res) => {
  const { challengeToken, otp } = mfaVerifySchema.parse(req.body);
  const user = await User.findOne({
    mfaChallengeHash: sha256(challengeToken),
    mfaChallengeExpiresAt: { $gt: new Date() },
  }).select('+mfaSecret +mfaChallengeHash +mfaChallengeExpiresAt');

  if (!user || !user.active || !user.mfaSecret) {
    throw new AppError('MFA challenge expired or invalid.', 401, 'INVALID_MFA');
  }

  const secret = decryptField(user.mfaSecret);
  if (!verifyTotpCode(secret, otp)) {
    await recordAudit({
      hostelId: user.hostelId,
      actor: `${user.name} (${user.role})`,
      actorUserId: user._id,
      action: 'MFA_FAILED',
      module: 'Auth',
      recordId: user._id,
      summary: 'Invalid TOTP verification on MFA challenge',
      ip: req.ip,
    });
    throw new AppError('Invalid MFA verification code.', 401, 'INVALID_MFA');
  }

  user.mfaChallengeHash = null;
  user.mfaChallengeExpiresAt = null;
  await user.save();

  const csrfToken = await createSessionForUser(user, req, res);

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'MFA_VERIFIED',
    module: 'Auth',
    recordId: user._id,
    summary: 'Completed two-factor TOTP verification',
    ip: req.ip,
  });

  res.json({ user: sanitizeUser(user), csrfToken });
});

authRouter.post('/mfa/setup', authenticate, async (req, res) => {
  const secret = generateTotpSecret();
  await User.findByIdAndUpdate(req.user._id, {
    mfaPendingSecret: encryptField(secret),
  });

  res.json({
    secret,
    otpAuthUri: buildOtpAuthUri({
      accountName: req.user.email || req.user.identifier,
      secret,
    }),
  });
});

authRouter.post('/mfa/verify-setup', authenticate, async (req, res) => {
  const { otp } = mfaConfirmSchema.parse(req.body);
  const user = await User.findById(req.user._id).select('+mfaPendingSecret +mfaSecret');
  if (!user || !user.mfaPendingSecret) {
    throw new AppError('No pending MFA setup found.', 400, 'MFA_NO_PENDING');
  }

  const pendingSecret = decryptField(user.mfaPendingSecret);
  if (!verifyTotpCode(pendingSecret, otp)) {
    throw new AppError('Invalid TOTP code for MFA enrollment.', 400, 'INVALID_MFA');
  }

  user.mfaSecret = encryptField(pendingSecret);
  user.mfaPendingSecret = null;
  user.mfaEnabled = true;
  await user.save();

  // Rotate current session & revoke other older sessions upon security level increase
  await Session.updateMany(
    { userId: user._id, _id: { $ne: req.session._id }, revokedAt: null },
    { revokedAt: new Date() }
  );
  req.session.revokedAt = new Date();
  await req.session.save();
  const csrfToken = await createSessionForUser(user, req, res, req.session._id);

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'MFA_ENABLED',
    module: 'Auth',
    recordId: user._id,
    summary: 'Enrolled TOTP MFA and rotated active session',
    ip: req.ip,
  });

  res.json({ mfaEnabled: true, csrfToken });
});

authRouter.post('/rotate-session', authenticate, async (req, res) => {
  const user = await User.findById(req.user._id);
  req.session.revokedAt = new Date();
  await req.session.save();

  const csrfToken = await createSessionForUser(user, req, res, req.session._id);

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'SESSION_ROTATED',
    module: 'Auth',
    recordId: user._id,
    summary: 'Rotated session token and CSRF token',
    ip: req.ip,
  });

  res.json({ ok: true, csrfToken });
});

authRouter.post('/logout', authenticate, async (req, res) => {
  req.session.revokedAt = new Date();
  await req.session.save();
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });

  await recordAudit({
    hostelId: req.user.hostelId,
    actor: `${req.user.name} (${req.user.role})`,
    actorUserId: req.user._id,
    action: 'LOGOUT',
    module: 'Auth',
    recordId: req.user._id,
    summary: 'User logged out of current session',
    ip: req.ip,
  });

  res.json({ ok: true });
});

authRouter.post('/logout-all', authenticate, async (req, res) => {
  await Session.updateMany({ userId: req.user._id, revokedAt: null }, { revokedAt: new Date() });
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });

  await recordAudit({
    hostelId: req.user.hostelId,
    actor: `${req.user.name} (${req.user.role})`,
    actorUserId: req.user._id,
    action: 'LOGOUT_ALL',
    module: 'Auth',
    recordId: req.user._id,
    summary: 'Revoked all active sessions for account',
    ip: req.ip,
  });

  res.json({ ok: true });
});

authRouter.post('/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 401, 'INVALID_CREDENTIALS');
  }
  if (currentPassword === newPassword) {
    throw new AppError('New password must differ from current password.', 400, 'PASSWORD_REUSE');
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();

  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });
  const csrfToken = await createSessionForUser(user, req, res, req.session._id);

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'PASSWORD_CHANGED',
    module: 'Auth',
    recordId: user._id,
    summary: 'Changed account password and revoked prior sessions',
    ip: req.ip,
  });

  res.json({ ok: true, csrfToken });
});

authRouter.get('/me', authenticate, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

authRouter.post('/forgot-password', authLimiter, async (req, res) => {
  const { identifier } = forgotPasswordSchema.parse(req.body);
  const clean = identifier.toLowerCase();

  const user = await User.findOne({
    $or: [{ email: clean }, { identifier }, { phone: identifier }],
  });

  if (user && user.active) {
    const rawToken = generateOpaqueToken(24);
    user.resetTokenHash = sha256(rawToken);
    user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();

    await recordAudit({
      hostelId: user.hostelId,
      actor: `${user.name} (${user.role})`,
      actorUserId: user._id,
      action: 'PASSWORD_RESET_REQUESTED',
      module: 'Auth',
      recordId: user._id,
      summary: 'Issued single-use 15-minute password reset token',
      ip: req.ip,
    });
  }

  res.json({
    message:
      'If an account matches those details, a single-use reset link (valid for 15 minutes) has been dispatched.',
  });
});

authRouter.post('/reset-password', authLimiter, async (req, res) => {
  const { token, newPassword } = resetPasswordSchema.parse(req.body);
  const tokenHash = sha256(token);

  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpiresAt');

  if (!user) {
    throw new AppError('Reset token is invalid or has expired.', 400, 'INVALID_TOKEN');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  await user.save();

  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });

  await recordAudit({
    hostelId: user.hostelId,
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'PASSWORD_RESET_COMPLETED',
    module: 'Auth',
    recordId: user._id,
    summary: 'Completed password reset and revoked all active sessions',
    ip: req.ip,
  });

  res.json({ message: 'Password updated. Please sign in again.' });
});
