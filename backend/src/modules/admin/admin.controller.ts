import { Request, Response } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, pool } from '../../db/client.js';
import { users } from '../../db/schema/users.js';
import { departments } from '../../db/schema/departments.js';
import { complaintCategories } from '../../db/schema/categories.js';
import { complaints } from '../../db/schema/complaints.js';
import { locationSessions, locationPoints } from '../../db/schema/tracking.js';
import { auditLogs, retentionRuns } from '../../db/schema/governance.js';
import { notifications } from '../../db/schema/assignments.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { runLocationRetentionJob } from '../../jobs/retention.job.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const updateUserSchema = z.object({
  role: z.enum(['CITIZEN', 'WORKER', 'SUPERVISOR', 'ADMIN']).optional(),
  departmentId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

const createDepartmentSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(20).toUpperCase(),
  description: z.string().max(500).optional(),
});

const createCategorySchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(30).toUpperCase(),
  description: z.string().max(500).optional(),
  defaultDepartmentId: z.string().uuid(),
});

export async function listUsers(_req: Request, res: Response): Promise<void> {
  try {
    const rows = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        departmentId: users.departmentId,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(200);

    res.json({ success: true, data: rows });
  } catch (error) {
    logger.error({ error }, 'Error listing users');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to list users.' } });
  }
}

export async function updateUserAccess(req: Request, res: Response): Promise<void> {
  const { userId } = req.params;
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid user update fields.', details: parsed.error.errors },
    });
    return;
  }

  if (req.user?.userId === userId && parsed.data.isActive === false) {
    res.status(400).json({
      success: false,
      error: { code: 'SELF_DISABLE_BLOCKED', message: 'Administrators cannot disable their own account.' },
    });
    return;
  }

  try {
    const [existing] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!existing) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found.' } });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
        ...(parsed.data.departmentId !== undefined ? { departmentId: parsed.data.departmentId } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        departmentId: users.departmentId,
        isActive: users.isActive,
      });

    await recordAuditEvent({
      actorId: req.user?.userId,
      action: 'ADMIN_USER_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      metadata: {
        previousRole: existing.role,
        newRole: updated.role,
        previousActive: existing.isActive,
        newActive: updated.isActive,
      },
    });

    res.json({ success: true, data: { user: updated } });
  } catch (error) {
    logger.error({ error }, 'Error updating user access');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to update user.' } });
  }
}

export async function listDepartments(_req: Request, res: Response): Promise<void> {
  try {
    const rows = await db.select().from(departments);
    res.json({ success: true, data: rows });
  } catch {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to load departments.' } });
  }
}

export async function createDepartment(req: Request, res: Response): Promise<void> {
  const parsed = createDepartmentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: parsed.error.errors } });
    return;
  }

  try {
    const [dept] = await db.insert(departments).values(parsed.data).returning();
    await recordAuditEvent({
      actorId: req.user?.userId,
      action: 'DEPARTMENT_CREATED',
      resourceType: 'department',
      resourceId: dept.id,
      metadata: { code: dept.code, name: dept.name },
    });
    res.status(201).json({ success: true, data: dept });
  } catch (error) {
    logger.error({ error }, 'Error creating department');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to create department.' } });
  }
}

export async function listCategoriesAdmin(_req: Request, res: Response): Promise<void> {
  try {
    const rows = await db.select().from(complaintCategories);
    res.json({ success: true, data: rows });
  } catch {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to load categories.' } });
  }
}

export async function createCategoryAdmin(req: Request, res: Response): Promise<void> {
  const parsed = createCategorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', details: parsed.error.errors } });
    return;
  }

  try {
    const [cat] = await db.insert(complaintCategories).values(parsed.data).returning();
    await recordAuditEvent({
      actorId: req.user?.userId,
      action: 'CATEGORY_CREATED',
      resourceType: 'complaint_category',
      resourceId: cat.id,
      metadata: { code: cat.code, defaultDepartmentId: cat.defaultDepartmentId },
    });
    res.status(201).json({ success: true, data: cat });
  } catch (error) {
    logger.error({ error }, 'Error creating category');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to create category.' } });
  }
}

export async function getStorageOverview(_req: Request, res: Response): Promise<void> {
  try {
    const [compCount] = await db.select({ count: sql<number>`count(*)` }).from(complaints);
    const [sessCount] = await db.select({ count: sql<number>`count(*)` }).from(locationSessions);
    const [ptsCount] = await db.select({ count: sql<number>`count(*)` }).from(locationPoints);
    const [notifCount] = await db.select({ count: sql<number>`count(*)` }).from(notifications);
    const [auditCount] = await db.select({ count: sql<number>`count(*)` }).from(auditLogs);

    let dbSizeBytes: number | null = null;
    try {
      const sizeRes = await pool.query('SELECT pg_database_size(current_database())::bigint AS bytes');
      dbSizeBytes = Number(sizeRes.rows[0]?.bytes ?? 0);
    } catch {}

    const budgetBytes = 1024 * 1024 * 1024; // 1 GB planning reference
    const usedPercent = dbSizeBytes !== null ? Number(((dbSizeBytes / budgetBytes) * 100).toFixed(2)) : null;

    res.json({
      success: true,
      data: {
        databaseSizeBytes: dbSizeBytes,
        budgetBytes,
        usedPercent,
        counts: {
          complaints: Number(compCount?.count ?? 0),
          locationSessions: Number(sessCount?.count ?? 0),
          locationPoints: Number(ptsCount?.count ?? 0),
          notifications: Number(notifCount?.count ?? 0),
          auditLogs: Number(auditCount?.count ?? 0),
        },
        policy: {
          locationPersistIntervalMs: env.LOCATION_PERSIST_INTERVAL_MS,
          locationPersistDistanceMeters: env.LOCATION_PERSIST_DISTANCE_METERS,
          locationRetentionDays: env.LOCATION_RETENTION_DAYS,
        },
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error reading storage overview');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to read storage stats.' } });
  }
}

export async function getRetentionRuns(_req: Request, res: Response): Promise<void> {
  try {
    const runs = await db
      .select()
      .from(retentionRuns)
      .orderBy(desc(retentionRuns.startedAt))
      .limit(30);
    res.json({ success: true, data: runs });
  } catch (error) {
    logger.error({ error }, 'Error fetching retention runs');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch retention runs.' } });
  }
}

export async function triggerRetentionJob(req: Request, res: Response): Promise<void> {
  const result = await runLocationRetentionJob();
  await recordAuditEvent({
    actorId: req.user?.userId,
    action: 'RETENTION_JOB_TRIGGERED',
    resourceType: 'retention_job',
    metadata: {
      status: result.status,
      sessionsProcessed: result.sessionsProcessed,
      rowsArchived: result.rowsArchived,
      rowsDeleted: result.rowsDeleted,
    },
  });

  res.json({ success: true, data: result });
}

export async function getAuditLogs(_req: Request, res: Response): Promise<void> {
  try {
    const rows = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(100);
    res.json({ success: true, data: rows });
  } catch (error) {
    logger.error({ error }, 'Error fetching audit logs');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch audit logs.' } });
  }
}
