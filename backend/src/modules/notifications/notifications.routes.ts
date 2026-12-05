import { Router } from 'express';
import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from './notifications.controller.js';
import { authenticate } from '../../middleware/auth.middleware.js';

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get('/', getMyNotifications);
notificationsRouter.patch('/read-all', markAllNotificationsRead);
notificationsRouter.patch('/:notificationId/read', markNotificationRead);
