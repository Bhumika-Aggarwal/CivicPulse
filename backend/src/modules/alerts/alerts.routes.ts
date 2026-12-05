import { Router } from 'express';
import { getActiveAlerts, getAlertById, purgeExpiredAlerts } from './alerts.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const alertsRouter = Router();

alertsRouter.get('/', getActiveAlerts);
alertsRouter.get('/:alertId', getAlertById);
alertsRouter.post('/purge-expired', authenticate, authorize(['SUPERVISOR', 'ADMIN']), purgeExpiredAlerts);
