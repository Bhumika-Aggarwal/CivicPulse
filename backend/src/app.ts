import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pool } from './db/client.js';

import { authRouter } from './modules/auth/auth.routes.js';
import { complaintRouter } from './modules/complaints/complaints.routes.js';
import { authorityRouter } from './modules/authority/authority.routes.js';
import { workerRouter } from './modules/worker/worker.routes.js';
import { mapRouter } from './modules/map/map.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';
import { alertsRouter } from './modules/alerts/alerts.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';

export const app = express();
app.set('trust proxy', 1);

// Global rate limiter
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

// Security and utility middleware
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// CSRF Origin check for cookie-authenticated state-changing requests
app.use((req: Request, res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    if (origin && origin !== env.CLIENT_ORIGIN) {
      return res.status(403).json({
        success: false,
        error: { code: 'CSRF_ORIGIN_MISMATCH', message: 'Invalid request origin' },
      });
    }
  }
  next();
});
app.use(
  pinoHttp({
    logger,
    autoLogging: {
      ignore: (req) => req.url === '/api/v1/health',
    },
  })
);

// Mount versioned modules
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/complaints', complaintRouter);
app.use('/api/v1/authority', authorityRouter);
app.use('/api/v1/worker', workerRouter);
app.use('/api/v1/map', mapRouter);
app.use('/api/v1/media', mediaRouter);
app.use('/api/v1/alerts', alertsRouter);
app.use('/api/v1/notifications', notificationsRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/ai', aiRouter);

// Health check endpoint
app.get('/api/v1/health', async (_req: Request, res: Response) => {
  let dbStatus = 'disconnected';
  try {
    const dbRes = await pool.query('SELECT 1 as connected');
    if (dbRes.rows[0]?.connected === 1) {
      dbStatus = 'connected';
    }
  } catch (err) {
    dbStatus = 'error';
    logger.warn({ error: err }, 'Database healthcheck probe failed.');
  }

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    success: dbStatus === 'connected',
    data: {
      status: dbStatus === 'connected' ? 'healthy' : 'degraded',
      service: 'civicpulse-backend',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      database: dbStatus,
    },
  });
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'The requested API route was not found.',
    },
  });
});

// Centralized error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  logger.error({ err }, 'Unhandled application error');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' ? 'An unexpected error occurred.' : err.message,
    },
  });
});
