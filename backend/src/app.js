import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { allocationRouter } from './routes/allocationRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { complaintRouter } from './routes/complaintRoutes.js';
import { feeRouter, feeWebhookRouter } from './routes/feeRoutes.js';
import { gateRouter } from './routes/gateRoutes.js';
import { governanceRouter } from './routes/governanceRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { idCardRouter } from './routes/idCardRoutes.js';
import { leaveRouter } from './routes/leaveRoutes.js';
import { structureRouter } from './routes/structureRoutes.js';
import { studentRouter } from './routes/studentRoutes.js';
import { AppError } from './utils/errors.js';

function stripNoSqlOperators(value) {
  if (Array.isArray(value)) return value.map(stripNoSqlOperators);
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = stripNoSqlOperators(v);
    }
    return clean;
  }
  return value;
}

function hasUnsafeNoSqlKeyOrNesting(value) {
  if (Array.isArray(value)) return value.some(hasUnsafeNoSqlKeyOrNesting);
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k.startsWith('$') || k.includes('.') || k.includes('[$')) return true;
      if (v && typeof v === 'object') return true;
    }
  }
  return false;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  if (env.enforceHttps) {
    app.use((req, _res, next) => {
      if (!req.secure && req.get('x-forwarded-proto') !== 'https') {
        return next(new AppError('HTTPS is required.', 403, 'HTTPS_REQUIRED'));
      }
      return next();
    });
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      hsts: env.isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      frameguard: { action: 'deny' },
    })
  );

  const allowedOrigins = String(env.corsOrigin)
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, cb) {
        const cleanOrigin = origin ? String(origin).replace(/\/+$/, '') : '';
        if (!cleanOrigin || allowedOrigins.includes(cleanOrigin)) return cb(null, true);
        return cb(new AppError('CORS origin not allowed.', 403, 'CORS_FORBIDDEN'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-HMS-Webhook-Signature'],
    })
  );

  const globalApiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: () => ((process.env.NODE_ENV || env.nodeEnv) === 'test' ? 5000 : 300),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down.',
        details: [],
      },
    },
  });

  app.use(
    express.json({
      limit: '100kb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(cookieParser());

  // NoSQL injection defense across body, query params, and route params
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripNoSqlOperators(req.body);
    }
    if (req.query && hasUnsafeNoSqlKeyOrNesting(req.query)) {
      return next(new AppError('Invalid query parameter.', 400, 'INVALID_QUERY'));
    }
    if (req.params && hasUnsafeNoSqlKeyOrNesting(req.params)) {
      return next(new AppError('Invalid route parameter.', 400, 'INVALID_PARAM'));
    }
    return next();
  });

  const healthHandler = (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ok' : 'degraded',
      service: 'hms-backend',
      database: dbReady ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  };

  app.get('/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  app.use('/api/v1', globalApiLimiter);
  app.use('/api/v1/fees/webhook', feeWebhookRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/structure', structureRouter);
  app.use('/api/v1', studentRouter);
  app.use('/api/v1/allocations', allocationRouter);
  app.use('/api/v1/fees', feeRouter);
  app.use('/api/v1/health-records', healthRouter);
  app.use('/api/v1/id-cards', idCardRouter);
  app.use('/api/v1/gate', gateRouter);
  app.use('/api/v1/complaints', complaintRouter);
  app.use('/api/v1/leave-applications', leaveRouter);
  app.use('/api/v1', governanceRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
