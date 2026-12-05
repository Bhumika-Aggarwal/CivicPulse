import { Request, Response } from 'express';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { notifications } from '../../db/schema/assignments.js';
import { logger } from '../../config/logger.js';

export async function getMyNotifications(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const items = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientId, req.user.userId))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const unreadCount = items.filter((n) => n.readAt === null).length;

    res.json({
      success: true,
      data: {
        notifications: items,
        unreadCount,
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error fetching user notifications');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load notifications.' },
    });
  }
}

export async function markNotificationRead(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { notificationId } = req.params;

  try {
    const [updated] = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.recipientId, req.user.userId)
        )
      )
      .returning();

    if (!updated) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Notification not found.' },
      });
      return;
    }

    res.json({ success: true, data: { notification: updated } });
  } catch (error) {
    logger.error({ error }, 'Error marking notification read');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update notification.' },
    });
  }
}

export async function markAllNotificationsRead(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const updated = await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(eq(notifications.recipientId, req.user.userId), isNull(notifications.readAt)))
      .returning({ id: notifications.id });

    res.json({
      success: true,
      data: { markedCount: updated.length },
    });
  } catch (error) {
    logger.error({ error }, 'Error marking all notifications read');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to mark notifications read.' },
    });
  }
}
