import { Request, Response } from 'express';
import { z } from 'zod';
import {
  getActiveTrackingStatus,
  startTrackingSession,
  stopTrackingSession,
} from './tracking.service.js';
import { logger } from '../../config/logger.js';

const coordsBodySchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyM: z.number().min(0).max(5000).optional(),
});

export async function startTaskTracking(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { taskId } = req.params;
  const parsed = coordsBodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid tracking start coordinates.', details: parsed.error.errors },
    });
    return;
  }

  const { latitude, longitude, accuracyM } = parsed.data;
  const coords =
    latitude !== undefined && longitude !== undefined ? { latitude, longitude, accuracyM } : undefined;

  try {
    const result = await startTrackingSession(req.user.userId, taskId, coords);
    if (!result.ok) {
      res.status(result.status).json({
        success: false,
        error: { code: result.code, message: result.message },
      });
      return;
    }

    res.status(201).json({
      success: true,
      data: {
        session: result.session,
        message: 'Live tracking session started.',
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start tracking session');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not start tracking session.' },
    });
  }
}

export async function stopTaskTracking(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { taskId } = req.params;
  const parsed = coordsBodySchema.safeParse(req.body || {});
  const data = parsed.success ? parsed.data : {};
  const coords =
    data.latitude !== undefined && data.longitude !== undefined
      ? { latitude: data.latitude, longitude: data.longitude, accuracyM: data.accuracyM }
      : undefined;

  try {
    const result = await stopTrackingSession(req.user.userId, taskId, coords);
    res.json({
      success: true,
      data: {
        ended: result.ended,
        message: result.ended ? 'Live tracking session stopped.' : 'No active tracking session found.',
      },
    });
  } catch (error) {
    logger.error({ error }, 'Failed to stop tracking session');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not stop tracking session.' },
    });
  }
}

export async function getTaskTrackingStatus(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const status = await getActiveTrackingStatus(req.user.userId, req.params.taskId);
    res.json({ success: true, data: status });
  } catch (error) {
    logger.error({ error }, 'Failed to get tracking status');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not get tracking status.' },
    });
  }
}
