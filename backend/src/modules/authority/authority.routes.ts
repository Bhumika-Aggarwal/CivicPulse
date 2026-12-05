import { Router } from 'express';
import {
  getDepartmentComplaints,
  getDepartmentWorkers,
  assignWorker,
  reassignWorker,
  verifyResolution,
  rejectResolution,
  reopenComplaint,
  getDashboardSummary,
} from './authority.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const authorityRouter = Router();

authorityRouter.use(authenticate);
authorityRouter.use(authorize(['SUPERVISOR', 'ADMIN']));

authorityRouter.get('/dashboard/summary', getDashboardSummary);
authorityRouter.get('/complaints', getDepartmentComplaints);
authorityRouter.get('/workers', getDepartmentWorkers);
authorityRouter.post('/complaints/:id/assign', assignWorker);
authorityRouter.post('/complaints/:id/reassign', reassignWorker);
authorityRouter.post('/complaints/:id/verify', verifyResolution);
authorityRouter.post('/complaints/:id/reject-resolution', rejectResolution);
authorityRouter.post('/complaints/:id/reopen', reopenComplaint);
