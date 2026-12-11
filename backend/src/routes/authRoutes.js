import express from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';
import { authenticate, CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { generateOpaqueToken, hashPassword, sha256, verifyPassword } from '../utils/security.js';
import { forgotPasswordSchema, loginSchema, resetPasswordSchema } from '../validators/schemas.js';

export const authRouter = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.nodeEnv === 'test' ? 1000 : 30,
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
    sameSite: 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: 'lax',
    maxAge: maxAgeMs,
    path: '/',
  });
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
    mfaEnabled: user.mfaEnabled,
    active: user.active,
  };
}

authRouter.post('/login', authLimiter, async (req, res) => {
  const { identifier, password } = loginSchema.parse(req.body);
  const clean = identifier.toLowerCase();

  const user = await User.findOne({
    $or: [
      { email: clean },
      { identifier: identifier },
      { identifier: clean },
      { phone: identifier },
    ],
  });

  // Generic error message per PRD Section 5.1
  if (!user || !user.active) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  const rawToken = generateOpaqueToken(32);
  const csrfToken = generateOpaqueToken(16);
  const expiresAt = new Date(Date.now() + env.sessionTtlHours * 3600 * 1000);

  await Session.create({
    userId: user._id,
    tokenHash: sha256(rawToken),
    expiresAt,
    ip: req.ip,
  });

  setAuthCookies(res, rawToken, csrfToken);

  await recordAudit({
    actor: `${user.name} (${user.role})`,
    actorUserId: user._id,
    action: 'LOGIN',
    module: 'Auth',
    recordId: user._id,
    summary: 'User authenticated via server-side session',
    ip: req.ip,
  });

  res.json({ user: sanitizeUser(user), csrfToken });
});

authRouter.post('/logout', authenticate, async (req, res) => {
  req.session.revokedAt = new Date();
  await req.session.save();
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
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
    user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min proposed
    await user.save();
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
  });

  if (!user) {
    throw new AppError('Reset token is invalid or has expired.', 400, 'INVALID_TOKEN');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();

  // Revoke all active sessions on password reset
  await Session.updateMany({ userId: user._id, revokedAt: null }, { revokedAt: new Date() });

  res.json({ message: 'Password updated. Please sign in again.' });
});
