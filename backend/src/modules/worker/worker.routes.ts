import { Router } from 'express';
import {
  getWorkerTasks,
  acceptTask,
  updateTaskStatus,
  submitResolution,
} from './worker.controller.js';
import {
  startTaskTracking,
  stopTaskTracking,
  getTaskTrackingStatus,
} from '../tracking/tracking.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const workerRouter = Router();

workerRouter.use(authenticate);
workerRouter.use(authorize(['WORKER', 'ADMIN']));

workerRouter.get('/tasks', getWorkerTasks);
workerRouter.post('/tasks/:taskId/accept', acceptTask);
workerRouter.post('/tasks/:taskId/status', updateTaskStatus);
workerRouter.post('/tasks/:taskId/resolution', submitResolution);

// Phase 5: Live Tracking session controls
workerRouter.post('/tasks/:taskId/tracking/start', startTaskTracking);
workerRouter.post('/tasks/:taskId/tracking/stop', stopTaskTracking);
workerRouter.get('/tasks/:taskId/tracking/status', getTaskTrackingStatus);
