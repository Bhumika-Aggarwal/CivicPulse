import { Router } from 'express';
import {
  listUsers,
  updateUserAccess,
  listDepartments,
  createDepartment,
  listCategoriesAdmin,
  createCategoryAdmin,
  getStorageOverview,
  getRetentionRuns,
  triggerRetentionJob,
  getAuditLogs,
} from './admin.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const adminRouter = Router();

adminRouter.use(authenticate);
adminRouter.use(authorize(['ADMIN']));

adminRouter.get('/users', listUsers);
adminRouter.patch('/users/:userId', updateUserAccess);

adminRouter.get('/departments', listDepartments);
adminRouter.post('/departments', createDepartment);

adminRouter.get('/categories', listCategoriesAdmin);
adminRouter.post('/categories', createCategoryAdmin);

adminRouter.get('/storage', getStorageOverview);
adminRouter.get('/retention-runs', getRetentionRuns);
adminRouter.post('/retention/run', triggerRetentionJob);
adminRouter.get('/audit-logs', getAuditLogs);
