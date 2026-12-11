import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { allocationRouter } from './routes/allocationRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { complaintRouter } from './routes/complaintRoutes.js';
import { feeRouter } from './routes/feeRoutes.js';
import { gateRouter } from './routes/gateRoutes.js';
import { governanceRouter } from './routes/governanceRoutes.js';
import { idCardRouter } from './routes/idCardRoutes.js';
import { leaveRouter } from './routes/leaveRoutes.js';
import { structureRouter } from './routes/structureRoutes.js';
import { studentRouter } from './routes/studentRoutes.js';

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

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Basic NoSQL operator sanitization
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripNoSqlOperators(req.body);
    }
    next();
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'hms-backend',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/structure', structureRouter);
  app.use('/api/v1', studentRouter);
  app.use('/api/v1/allocations', allocationRouter);
  app.use('/api/v1/fees', feeRouter);
  app.use('/api/v1/id-cards', idCardRouter);
  app.use('/api/v1/gate', gateRouter);
  app.use('/api/v1/complaints', complaintRouter);
  app.use('/api/v1/leave-applications', leaveRouter);
  app.use('/api/v1', governanceRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
