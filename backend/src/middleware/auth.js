import { env } from '../config/env.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { safeEqual } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { sha256 } from '../utils/security.js';

export const SESSION_COOKIE_NAME = 'hms_sid';
export const CSRF_COOKIE_NAME = 'hms_csrf';

export function getCookieOptions({ httpOnly = true, maxAgeMs } = {}) {
  const opts = {
    httpOnly,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/',
  };
  if (typeof maxAgeMs === 'number') {
    opts.maxAge = maxAgeMs;
  }
  return opts;
}

export function clearAuthCookies(res) {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieOptions({ httpOnly: true }));
  res.clearCookie(CSRF_COOKIE_NAME, getCookieOptions({ httpOnly: false }));
}

export async function authenticate(req, res, next) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
  }

  const tokenHash = sha256(rawToken);
  const session = await Session.findOne({
    tokenHash,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!session) {
    return next(new AppError('Session expired or invalid.', 401, 'UNAUTHORIZED'));
  }

  const now = Date.now();
  const lastActivity = session.lastActivityAt ? new Date(session.lastActivityAt).getTime() : session.createdAt.getTime();
  const idleLimitMs = env.sessionIdleMinutes * 60 * 1000;
  if (now - lastActivity > idleLimitMs) {
    session.revokedAt = new Date();
    await session.save();
    clearAuthCookies(res);
    return next(new AppError('Session expired due to inactivity. Please sign in again.', 401, 'SESSION_IDLE_EXPIRED'));
  }

  const user = await User.findById(session.userId).lean();
  if (!user || !user.active) {
    return next(new AppError('Account is inactive or unavailable.', 401, 'UNAUTHORIZED'));
  }

  // CSRF double-submit verification with timing-safe equality for state-changing requests
  const mutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (mutating) {
    const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
    const csrfHeader = req.get('x-csrf-token');
    if (!csrfCookie || !csrfHeader || !safeEqual(String(csrfCookie), String(csrfHeader))) {
      return next(new AppError('Invalid or missing CSRF token.', 403, 'CSRF_ERROR'));
    }
  }

  if (now - lastActivity > 60 * 1000) {
    await Session.updateOne({ _id: session._id }, { $set: { lastActivityAt: new Date() } });
  }

  req.user = user;
  req.session = session;
  return next();
}

export function requireRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
    }
    return next();
  };
}
