import { Request, Response } from 'express';
import { eq, desc, and, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { complaints, complaintMedia, complaintStatusHistory } from '../../db/schema/complaints.js';
import { assignments, notifications } from '../../db/schema/assignments.js';
import { resolutionEvidence } from '../../db/schema/resolution.js';
import { users } from '../../db/schema/users.js';
import { departments } from '../../db/schema/departments.js';
import { complaintCategories } from '../../db/schema/categories.js';
import { canTransitionComplaintStatus, ComplaintStatus } from '../complaints/lifecycle.js';
import { recordAuditEvent } from '../audit/audit.service.js';
import { logger } from '../../config/logger.js';

const verifySchema = z.object({
  note: z.string().trim().max(1000).optional(),
});

const reasonSchema = z.object({
  reason: z.string().trim().min(5, 'A clear reason (min 5 characters) is required.').max(1000),
});

const reassignSchema = z.object({
  workerId: z.string().uuid('Valid workerId is required'),
  reason: z.string().trim().min(5, 'Reassignment reason (min 5 characters) is required.').max(500),
});

function hasDepartmentAccess(
  user: Express.Request['user'],
  complaintDepartmentId: string
): boolean {
  if (!user) return false;
  if (user.role === 'ADMIN') return true;
  if (user.role === 'SUPERVISOR') {
    // Fail-closed: supervisor must have an assigned department matching the complaint
    return Boolean(user.departmentId && user.departmentId === complaintDepartmentId);
  }
  return false;
}

export async function getDepartmentComplaints(req: Request, res: Response): Promise<void> {
  const supervisor = req.user;
  if (!supervisor) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const scopeCondition =
      supervisor.role === 'SUPERVISOR' && supervisor.departmentId
        ? eq(complaints.departmentId, supervisor.departmentId)
        : undefined;

    const list = await db
      .select({
        id: complaints.id,
        complaintNumber: complaints.complaintNumber,
        title: complaints.title,
        description: complaints.description,
        status: complaints.status,
        priority: complaints.priority,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        addressText: complaints.addressText,
        createdAt: complaints.createdAt,
        resolvedAt: complaints.resolvedAt,
        departmentId: complaints.departmentId,
        categoryName: complaintCategories.name,
        departmentName: departments.name,
        citizenName: users.fullName,
      })
      .from(complaints)
      .innerJoin(complaintCategories, eq(complaints.categoryId, complaintCategories.id))
      .innerJoin(departments, eq(complaints.departmentId, departments.id))
      .innerJoin(users, eq(complaints.citizenId, users.id))
      .where(scopeCondition)
      .orderBy(desc(complaints.createdAt));

    if (list.length === 0) {
      res.json({ success: true, data: [] });
      return;
    }

    const complaintIds = list.map((c) => c.id);
    const allMedia = await db
      .select()
      .from(complaintMedia)
      .where(inArray(complaintMedia.complaintId, complaintIds));
    const allEvidence = await db
      .select()
      .from(resolutionEvidence)
      .where(inArray(resolutionEvidence.complaintId, complaintIds))
      .orderBy(desc(resolutionEvidence.submittedAt));

    const enriched = list.map((item) => ({
      ...item,
      beforeMedia: allMedia.filter((m) => m.complaintId === item.id),
      resolutionEvidence: allEvidence.filter((e) => e.complaintId === item.id),
    }));

    res.json({ success: true, data: enriched });
  } catch (error) {
    logger.error({ error }, 'Error fetching authority complaints');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch complaints.' } });
  }
}

export async function getDepartmentWorkers(req: Request, res: Response): Promise<void> {
  try {
    const conditions = [eq(users.role, 'WORKER'), eq(users.isActive, true)];
    if (req.user?.role === 'SUPERVISOR' && req.user.departmentId) {
      conditions.push(eq(users.departmentId, req.user.departmentId));
    }

    const workers = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        departmentId: users.departmentId,
      })
      .from(users)
      .where(and(...conditions));

    res.json({ success: true, data: workers });
  } catch (error) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch workers.' } });
  }
}

export async function assignWorker(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const { workerId, reason } = req.body;

  if (!req.user || !workerId) {
    res.status(400).json({ success: false, error: { code: 'BAD_REQUEST', message: 'workerId is required' } });
    return;
  }

  try {
    const [complaint] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!complaint) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found.' } });
      return;
    }

    if (!hasDepartmentAccess(req.user, complaint.departmentId)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Outside your department scope.' } });
      return;
    }

    const [worker] = await db.select().from(users).where(eq(users.id, workerId)).limit(1);
    if (!worker || !worker.isActive || worker.role !== 'WORKER') {
      res.status(400).json({ success: false, error: { code: 'INVALID_WORKER', message: 'Selected user is not an active worker.' } });
      return;
    }

    const [newAssignment] = await db
      .insert(assignments)
      .values({
        complaintId: id,
        workerId,
        assignedBy: req.user.userId,
        status: 'PENDING',
        reason: reason || 'Assigned by supervisor for resolution.',
      })
      .returning();

    await db
      .update(complaints)
      .set({ status: 'ASSIGNED', updatedAt: new Date() })
      .where(eq(complaints.id, id));

    await db.insert(complaintStatusHistory).values({
      complaintId: id,
      fromStatus: complaint.status,
      toStatus: 'ASSIGNED',
      changedBy: req.user.userId,
      note: reason ? `Worker assigned: ${reason}` : 'Worker assigned by supervisor.',
    });

    await db.insert(notifications).values({
      recipientId: workerId,
      type: 'TASK_ASSIGNED',
      title: 'New Field Task Assigned',
      message: `You have been assigned complaint ${complaint.complaintNumber}: ${complaint.title}`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    await recordAuditEvent({
      actorId: req.user.userId,
      action: 'COMPLAINT_ASSIGNED',
      resourceType: 'complaint',
      resourceId: id,
      metadata: { workerId, complaintNumber: complaint.complaintNumber },
    });

    res.json({
      success: true,
      data: {
        assignment: newAssignment,
        message: 'Worker assigned successfully.',
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error assigning worker');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to assign worker.' } });
  }
}

export async function reassignWorker(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const parsed = reassignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Valid workerId and reason are required.', details: parsed.error.errors },
    });
    return;
  }

  try {
    const [complaint] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!complaint) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found.' } });
      return;
    }

    if (!hasDepartmentAccess(req.user, complaint.departmentId)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Outside your department scope.' } });
      return;
    }

    // Cancel any open assignments without deleting historical rows (PRD §11.2)
    await db
      .update(assignments)
      .set({ status: 'CANCELLED', endedAt: new Date() })
      .where(and(eq(assignments.complaintId, id), inArray(assignments.status, ['PENDING', 'ACCEPTED'])));

    const [newAssignment] = await db
      .insert(assignments)
      .values({
        complaintId: id,
        workerId: parsed.data.workerId,
        assignedBy: req.user!.userId,
        status: 'PENDING',
        reason: parsed.data.reason,
      })
      .returning();

    await db
      .update(complaints)
      .set({ status: 'ASSIGNED', updatedAt: new Date() })
      .where(eq(complaints.id, id));

    await db.insert(complaintStatusHistory).values({
      complaintId: id,
      fromStatus: complaint.status,
      toStatus: 'ASSIGNED',
      changedBy: req.user!.userId,
      note: `Reassigned worker: ${parsed.data.reason}`,
    });

    await db.insert(notifications).values({
      recipientId: parsed.data.workerId,
      type: 'TASK_REASSIGNED',
      title: 'Task Reassigned to You',
      message: `Complaint ${complaint.complaintNumber} has been reassigned to you. Reason: ${parsed.data.reason}`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    await recordAuditEvent({
      actorId: req.user?.userId,
      action: 'COMPLAINT_REASSIGNED',
      resourceType: 'complaint',
      resourceId: id,
      metadata: { newWorkerId: parsed.data.workerId, reason: parsed.data.reason },
    });

    res.json({ success: true, data: { assignment: newAssignment, message: 'Complaint reassigned.' } });
  } catch (error) {
    logger.error({ error }, 'Error reassigning worker');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to reassign complaint.' } });
  }
}

export async function verifyResolution(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { id } = req.params;
  const parsed = verifySchema.safeParse(req.body || {});
  const verifierNote = parsed.success ? parsed.data.note : undefined;

  try {
    const [complaint] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!complaint) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found.' } });
      return;
    }

    if (!hasDepartmentAccess(req.user, complaint.departmentId)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Outside your department scope.' } });
      return;
    }

    const transition = canTransitionComplaintStatus(
      complaint.status as ComplaintStatus,
      'RESOLVED',
      req.user.role
    );

    if (!transition.allowed) {
      res.status(400).json({ success: false, error: { code: 'INVALID_TRANSITION', message: transition.reason } });
      return;
    }

    // Require resolution evidence before approval (PRD §6.5 & §18)
    const evidenceRows = await db
      .select()
      .from(resolutionEvidence)
      .where(eq(resolutionEvidence.complaintId, id))
      .limit(1);

    if (evidenceRows.length === 0) {
      res.status(400).json({
        success: false,
        error: { code: 'EVIDENCE_MISSING', message: 'Cannot resolve complaint without worker evidence.' },
      });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(complaints)
      .set({
        status: 'RESOLVED',
        resolvedAt: now,
        closedAt: now,
        updatedAt: now,
      })
      .where(eq(complaints.id, id))
      .returning();

    await db.insert(complaintStatusHistory).values({
      complaintId: id,
      fromStatus: complaint.status,
      toStatus: 'RESOLVED',
      changedBy: req.user.userId,
      note: verifierNote ? `Verified & Resolved: ${verifierNote}` : 'Resolution evidence verified and closed by supervisor.',
    });

    await db.insert(notifications).values({
      recipientId: complaint.citizenId,
      type: 'COMPLAINT_RESOLVED',
      title: 'Complaint Resolved',
      message: `Your complaint ${complaint.complaintNumber} has been verified and marked Resolved.`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    await recordAuditEvent({
      actorId: req.user.userId,
      action: 'COMPLAINT_VERIFIED_RESOLVED',
      resourceType: 'complaint',
      resourceId: id,
      metadata: { complaintNumber: complaint.complaintNumber },
    });

    logger.info({ complaintId: id, verifierId: req.user.userId }, 'Complaint verified and resolved');

    res.json({
      success: true,
      data: { complaint: updated, message: 'Complaint verified and resolved.' },
    });
  } catch (error) {
    logger.error({ error }, 'Error verifying resolution');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to verify resolution.' } });
  }
}

export async function rejectResolution(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { id } = req.params;
  const parsed = reasonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'REASON_REQUIRED', message: 'Rejection reason (min 5 chars) is required.', details: parsed.error.errors },
    });
    return;
  }

  try {
    const [complaint] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!complaint) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found.' } });
      return;
    }

    if (!hasDepartmentAccess(req.user, complaint.departmentId)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Outside your department scope.' } });
      return;
    }

    const transition = canTransitionComplaintStatus(
      complaint.status as ComplaintStatus,
      'IN_PROGRESS',
      req.user.role
    );
    if (!transition.allowed) {
      res.status(400).json({ success: false, error: { code: 'INVALID_TRANSITION', message: transition.reason } });
      return;
    }

    await db
      .update(complaints)
      .set({ status: 'IN_PROGRESS', updatedAt: new Date() })
      .where(eq(complaints.id, id));

    // Reopen latest assignment so worker can resubmit evidence
    const [latestAssignment] = await db
      .select()
      .from(assignments)
      .where(eq(assignments.complaintId, id))
      .orderBy(desc(assignments.assignedAt))
      .limit(1);

    if (latestAssignment) {
      await db
        .update(assignments)
        .set({ status: 'ACCEPTED', endedAt: null })
        .where(eq(assignments.id, latestAssignment.id));

      await db.insert(notifications).values({
        recipientId: latestAssignment.workerId,
        type: 'RESOLUTION_REJECTED',
        title: 'Resolution Evidence Rejected',
        message: `Complaint ${complaint.complaintNumber} requires rework: ${parsed.data.reason}`,
        resourceType: 'complaint',
        resourceId: complaint.id,
      });
    }

    await db.insert(complaintStatusHistory).values({
      complaintId: id,
      fromStatus: complaint.status,
      toStatus: 'IN_PROGRESS',
      changedBy: req.user.userId,
      note: `Verification rejected: ${parsed.data.reason}`,
    });

    await recordAuditEvent({
      actorId: req.user.userId,
      action: 'RESOLUTION_REJECTED',
      resourceType: 'complaint',
      resourceId: id,
      metadata: { reason: parsed.data.reason },
    });

    res.json({
      success: true,
      data: { status: 'IN_PROGRESS', message: 'Resolution rejected and returned to field worker.' },
    });
  } catch (error) {
    logger.error({ error }, 'Error rejecting resolution');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to reject resolution.' } });
  }
}

export async function reopenComplaint(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { id } = req.params;
  const parsed = reasonSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'REASON_REQUIRED', message: 'Reopen reason (min 5 chars) is required.', details: parsed.error.errors },
    });
    return;
  }

  try {
    const [complaint] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!complaint) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Complaint not found.' } });
      return;
    }

    if (!hasDepartmentAccess(req.user, complaint.departmentId)) {
      res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Outside your department scope.' } });
      return;
    }

    const transition = canTransitionComplaintStatus(
      complaint.status as ComplaintStatus,
      'REOPENED',
      req.user.role
    );
    if (!transition.allowed) {
      res.status(400).json({ success: false, error: { code: 'INVALID_TRANSITION', message: transition.reason } });
      return;
    }

    // Preserve resolvedAt and all prior history; only update current status & closedAt (PRD §6.5)
    await db
      .update(complaints)
      .set({ status: 'REOPENED', closedAt: null, updatedAt: new Date() })
      .where(eq(complaints.id, id));

    await db.insert(complaintStatusHistory).values({
      complaintId: id,
      fromStatus: complaint.status,
      toStatus: 'REOPENED',
      changedBy: req.user.userId,
      note: `Reopened by authority: ${parsed.data.reason}`,
    });

    await db.insert(notifications).values({
      recipientId: complaint.citizenId,
      type: 'COMPLAINT_REOPENED',
      title: 'Complaint Reopened',
      message: `Complaint ${complaint.complaintNumber} has been reopened for further review: ${parsed.data.reason}`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    await recordAuditEvent({
      actorId: req.user.userId,
      action: 'COMPLAINT_REOPENED',
      resourceType: 'complaint',
      resourceId: id,
      metadata: { reason: parsed.data.reason },
    });

    res.json({
      success: true,
      data: { status: 'REOPENED', message: 'Complaint reopened while preserving prior history.' },
    });
  } catch (error) {
    logger.error({ error }, 'Error reopening complaint');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to reopen complaint.' } });
  }
}

export async function getDashboardSummary(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const scopeCondition =
      req.user.role === 'SUPERVISOR' && req.user.departmentId
        ? eq(complaints.departmentId, req.user.departmentId)
        : undefined;

    const rows = await db
      .select({
        id: complaints.id,
        status: complaints.status,
        priority: complaints.priority,
        createdAt: complaints.createdAt,
        categoryName: complaintCategories.name,
      })
      .from(complaints)
      .innerJoin(complaintCategories, eq(complaints.categoryId, complaintCategories.id))
      .where(scopeCondition);

    const overdueThresholdMs = 48 * 60 * 60 * 1000; // Default 48h SLA
    const nowMs = Date.now();

    const kpis = {
      total: rows.length,
      submitted: 0,
      unassigned: 0,
      assigned: 0,
      inProgress: 0,
      awaitingVerification: 0,
      resolved: 0,
      reopened: 0,
      overdue: 0,
    };

    const categoryMap = new Map<string, number>();
    const priorityMap = new Map<string, number>([
      ['LOW', 0],
      ['MEDIUM', 0],
      ['HIGH', 0],
      ['URGENT', 0],
    ]);

    for (const r of rows) {
      if (r.status === 'SUBMITTED') {
        kpis.submitted += 1;
        kpis.unassigned += 1;
      } else if (r.status === 'REOPENED') {
        kpis.reopened += 1;
        kpis.unassigned += 1;
      } else if (r.status === 'ASSIGNED' || r.status === 'ACCEPTED') {
        kpis.assigned += 1;
      } else if (['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'].includes(r.status)) {
        kpis.inProgress += 1;
      } else if (r.status === 'SUBMITTED_FOR_VERIFICATION') {
        kpis.awaitingVerification += 1;
      } else if (r.status === 'RESOLVED') {
        kpis.resolved += 1;
      }

      if (!['RESOLVED', 'CANCELLED', 'REJECTED'].includes(r.status)) {
        if (nowMs - r.createdAt.getTime() > overdueThresholdMs) {
          kpis.overdue += 1;
        }
      }

      categoryMap.set(r.categoryName, (categoryMap.get(r.categoryName) || 0) + 1);
      priorityMap.set(r.priority, (priorityMap.get(r.priority) || 0) + 1);
    }

    const byCategory = Array.from(categoryMap.entries()).map(([name, count]) => ({
      name,
      count,
    }));
    const byPriority = Array.from(priorityMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));

    res.json({
      success: true,
      data: {
        kpis,
        byCategory,
        byPriority,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error computing authority dashboard summary');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to generate dashboard summary.' },
    });
  }
}
