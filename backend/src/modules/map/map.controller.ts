import { Request, Response } from 'express';
import { z } from 'zod';
import { and, between, desc, eq, inArray, SQL } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { complaints } from '../../db/schema/complaints.js';
import { assignments } from '../../db/schema/assignments.js';
import { complaintCategories } from '../../db/schema/categories.js';
import { departments } from '../../db/schema/departments.js';
import { getScopedLiveWorkers } from '../tracking/tracking.utils.js';
import { logger } from '../../config/logger.js';

const mapComplaintsQuerySchema = z.object({
  minLat: z.coerce.number().min(-90).max(90).optional(),
  maxLat: z.coerce.number().min(-90).max(90).optional(),
  minLng: z.coerce.number().min(-180).max(180).optional(),
  maxLng: z.coerce.number().min(-180).max(180).optional(),
  status: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  departmentId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export async function getMapComplaints(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const parsed = mapComplaintsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid map query bounds or filters.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  const { minLat, maxLat, minLng, maxLng, status, priority, departmentId, limit } = parsed.data;

  try {
    const conditions: SQL[] = [];

    // Geographic bounding box filter
    if (
      minLat !== undefined &&
      maxLat !== undefined &&
      minLng !== undefined &&
      maxLng !== undefined
    ) {
      conditions.push(between(complaints.latitude, Math.min(minLat, maxLat), Math.max(minLat, maxLat)));
      conditions.push(between(complaints.longitude, Math.min(minLng, maxLng), Math.max(minLng, maxLng)));
    }

    // Role-based scope enforcement (PRD §4 & §12.7)
    if (req.user.role === 'CITIZEN') {
      conditions.push(eq(complaints.citizenId, req.user.userId));
    } else if (req.user.role === 'SUPERVISOR' && req.user.departmentId) {
      conditions.push(eq(complaints.departmentId, req.user.departmentId));
    } else if (req.user.role === 'WORKER') {
      const assignedRows = await db
        .select({ complaintId: assignments.complaintId })
        .from(assignments)
        .where(eq(assignments.workerId, req.user.userId));
      const ids = assignedRows.map((r) => r.complaintId);
      if (ids.length === 0) {
        res.json({ success: true, data: [], meta: { total: 0, limit } });
        return;
      }
      conditions.push(inArray(complaints.id, ids));
    } else if (req.user.role === 'ADMIN' && departmentId) {
      conditions.push(eq(complaints.departmentId, departmentId));
    }

    if (status) {
      conditions.push(eq(complaints.status, status as any));
    }
    if (priority) {
      conditions.push(eq(complaints.priority, priority));
    }

    const rows = await db
      .select({
        id: complaints.id,
        complaintNumber: complaints.complaintNumber,
        title: complaints.title,
        status: complaints.status,
        priority: complaints.priority,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        addressText: complaints.addressText,
        createdAt: complaints.createdAt,
        categoryName: complaintCategories.name,
        departmentName: departments.name,
      })
      .from(complaints)
      .innerJoin(complaintCategories, eq(complaints.categoryId, complaintCategories.id))
      .innerJoin(departments, eq(complaints.departmentId, departments.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(complaints.createdAt))
      .limit(limit);

    res.json({
      success: true,
      data: rows,
      meta: { count: rows.length, limit },
    });
  } catch (error) {
    logger.error({ error }, 'Error loading bounded map complaints');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load map complaints.' },
    });
  }
}

export async function getMapWorkers(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const scopedDeptId =
    req.user.role === 'SUPERVISOR'
      ? req.user.departmentId || '__unassigned__'
      : typeof req.query.departmentId === 'string'
      ? req.query.departmentId
      : undefined;

  const workers = getScopedLiveWorkers(scopedDeptId);

  res.json({
    success: true,
    data: workers,
    meta: {
      activeCount: workers.filter((w) => !w.isStale).length,
      staleCount: workers.filter((w) => w.isStale).length,
    },
  });
}
