import { Request, Response } from 'express';
import { eq, desc, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { complaints, complaintStatusHistory } from '../../db/schema/complaints.js';
import { assignments, notifications } from '../../db/schema/assignments.js';
import { locationSessions, locationPoints } from '../../db/schema/tracking.js';
import { resolutionEvidence } from '../../db/schema/resolution.js';
import { inMemoryLivePositions } from '../tracking/tracking.utils.js';
import { stopTrackingSession } from '../tracking/tracking.service.js';
import {
  canTransitionComplaintStatus,
  ComplaintStatus,
  validateResolutionPayload,
} from '../complaints/lifecycle.js';
import { complaintCategories } from '../../db/schema/categories.js';
import { departments } from '../../db/schema/departments.js';
import { logger } from '../../config/logger.js';

const submitResolutionSchema = z.object({
  note: z.string().trim().min(10, 'Resolution note must be at least 10 characters').max(2000),
  evidenceUrl: z.string().url('A valid evidence photo URL is required'),
  publicId: z.string().min(1, 'Evidence publicId is required').max(255),
});

export async function getWorkerTasks(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const tasks = await db
      .select({
        assignmentId: assignments.id,
        assignmentStatus: assignments.status,
        assignedAt: assignments.assignedAt,
        acceptedAt: assignments.acceptedAt,
        complaintId: complaints.id,
        complaintNumber: complaints.complaintNumber,
        title: complaints.title,
        description: complaints.description,
        complaintStatus: complaints.status,
        priority: complaints.priority,
        latitude: complaints.latitude,
        longitude: complaints.longitude,
        addressText: complaints.addressText,
        categoryName: complaintCategories.name,
        departmentName: departments.name,
      })
      .from(assignments)
      .innerJoin(complaints, eq(assignments.complaintId, complaints.id))
      .innerJoin(complaintCategories, eq(complaints.categoryId, complaintCategories.id))
      .innerJoin(departments, eq(complaints.departmentId, departments.id))
      .where(eq(assignments.workerId, req.user.userId))
      .orderBy(desc(assignments.assignedAt));

    res.json({ success: true, data: tasks });
  } catch (error) {
    logger.error({ error }, 'Error fetching worker tasks');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to fetch tasks.' } });
  }
}

export async function acceptTask(req: Request, res: Response): Promise<void> {
  const { taskId } = req.params;
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const [assignment] = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, taskId), eq(assignments.workerId, req.user.userId)))
      .limit(1);

    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned task not found.' } });
      return;
    }

    await db
      .update(assignments)
      .set({ status: 'ACCEPTED', acceptedAt: new Date() })
      .where(eq(assignments.id, taskId));

    await db
      .update(complaints)
      .set({ status: 'ACCEPTED', updatedAt: new Date() })
      .where(eq(complaints.id, assignment.complaintId));

    await db.insert(complaintStatusHistory).values({
      complaintId: assignment.complaintId,
      fromStatus: 'ASSIGNED',
      toStatus: 'ACCEPTED',
      changedBy: req.user.userId,
      note: 'Field worker accepted task assignment.',
    });

    res.json({ success: true, data: { message: 'Task accepted.' } });
  } catch (error) {
    logger.error({ error }, 'Error accepting task');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to accept task.' } });
  }
}

export async function updateTaskStatus(req: Request, res: Response): Promise<void> {
  const { taskId } = req.params;
  const { toStatus, note } = req.body;

  const validTransitions = ['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'];
  if (!validTransitions.includes(toStatus)) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_TRANSITION', message: `Permitted transitions: ${validTransitions.join(', ')}` },
    });
    return;
  }

  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  try {
    const [assignment] = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, taskId), eq(assignments.workerId, req.user.userId)))
      .limit(1);

    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned task not found.' } });
      return;
    }

    const [complaint] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, assignment.complaintId))
      .limit(1);

    const transition = canTransitionComplaintStatus(
      complaint.status as ComplaintStatus,
      toStatus as ComplaintStatus,
      req.user.role
    );

    if (!transition.allowed && complaint.status !== toStatus) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_TRANSITION', message: transition.reason },
      });
      return;
    }

    await db
      .update(complaints)
      .set({ status: toStatus as any, updatedAt: new Date() })
      .where(eq(complaints.id, assignment.complaintId));

    await db.insert(complaintStatusHistory).values({
      complaintId: assignment.complaintId,
      fromStatus: complaint.status,
      toStatus,
      changedBy: req.user.userId,
      note: note || `Worker moved status to ${toStatus}`,
    });

    const livePos = inMemoryLivePositions.get(req.user.userId);
    if (livePos && livePos.taskId === taskId) {
      livePos.complaintStatus = toStatus;
    }

    if (toStatus === 'ARRIVED') {
      const [activeSession] = await db
        .select()
        .from(locationSessions)
        .where(
          and(
            eq(locationSessions.workerId, req.user.userId),
            eq(locationSessions.assignmentId, taskId),
            eq(locationSessions.isActive, true)
          )
        )
        .limit(1);

      if (activeSession && livePos) {
        await db
          .update(locationSessions)
          .set({
            arrivalLatitude: livePos.latitude,
            arrivalLongitude: livePos.longitude,
          })
          .where(eq(locationSessions.id, activeSession.id));

        await db.insert(locationPoints).values({
          sessionId: activeSession.id,
          latitude: livePos.latitude,
          longitude: livePos.longitude,
          accuracyM: livePos.accuracyM,
          recordedAt: new Date(),
        });
      }
    }

    await db.insert(notifications).values({
      recipientId: complaint.citizenId,
      type: 'STATUS_UPDATED',
      title: 'Complaint Status Update',
      message: `Your complaint ${complaint.complaintNumber} is now ${toStatus.replace(/_/g, ' ')}.`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    res.json({ success: true, data: { status: toStatus, message: 'Status updated successfully.' } });
  } catch (error) {
    logger.error({ error }, 'Error updating task status');
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to update task status.' } });
  }
}

export async function submitResolution(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const { taskId } = req.params;
  const parsed = submitResolutionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Resolution note and after-work evidence photo are required.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  const domainCheck = validateResolutionPayload(parsed.data);
  if (!domainCheck.valid) {
    res.status(400).json({
      success: false,
      error: { code: 'EVIDENCE_REQUIRED', message: domainCheck.reason },
    });
    return;
  }

  try {
    const [assignment] = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, taskId), eq(assignments.workerId, req.user.userId)))
      .limit(1);

    if (!assignment) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Assigned task not found.' } });
      return;
    }

    const [complaint] = await db
      .select()
      .from(complaints)
      .where(eq(complaints.id, assignment.complaintId))
      .limit(1);

    const transition = canTransitionComplaintStatus(
      complaint.status as ComplaintStatus,
      'SUBMITTED_FOR_VERIFICATION',
      req.user.role
    );

    if (!transition.allowed) {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_TRANSITION', message: transition.reason },
      });
      return;
    }

    // 1. Save resolution evidence record
    const [evidence] = await db
      .insert(resolutionEvidence)
      .values({
        complaintId: complaint.id,
        assignmentId: assignment.id,
        workerId: req.user.userId,
        secureUrl: parsed.data.evidenceUrl,
        publicId: parsed.data.publicId,
        note: parsed.data.note,
      })
      .returning();

    // 2. Update complaint & assignment status
    await db
      .update(complaints)
      .set({ status: 'SUBMITTED_FOR_VERIFICATION', updatedAt: new Date() })
      .where(eq(complaints.id, complaint.id));

    await db
      .update(assignments)
      .set({ status: 'COMPLETED', endedAt: new Date() })
      .where(eq(assignments.id, assignment.id));

    // 3. Stop active GPS tracking session automatically (PRD §6.4 & §7.4)
    await stopTrackingSession(req.user.userId, taskId).catch(() => {});

    // 4. Append immutable status history
    await db.insert(complaintStatusHistory).values({
      complaintId: complaint.id,
      fromStatus: complaint.status,
      toStatus: 'SUBMITTED_FOR_VERIFICATION',
      changedBy: req.user.userId,
      note: `Work completed & evidence submitted: ${parsed.data.note}`,
    });

    // 5. Notify citizen that verification is underway
    await db.insert(notifications).values({
      recipientId: complaint.citizenId,
      type: 'RESOLUTION_SUBMITTED',
      title: 'Work Completed — Pending Verification',
      message: `Field work for ${complaint.complaintNumber} has been submitted for supervisor verification.`,
      resourceType: 'complaint',
      resourceId: complaint.id,
    });

    logger.info({ complaintId: complaint.id, evidenceId: evidence.id }, 'Resolution evidence submitted');

    res.status(201).json({
      success: true,
      data: {
        evidence,
        status: 'SUBMITTED_FOR_VERIFICATION',
        message: 'Resolution evidence submitted for supervisor verification.',
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error submitting resolution evidence');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to submit resolution evidence.' },
    });
  }
}
