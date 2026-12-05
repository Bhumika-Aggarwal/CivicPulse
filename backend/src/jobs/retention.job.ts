import { and, eq, isNull, lte, isNotNull } from 'drizzle-orm';
import { db } from '../db/client.js';
import { locationSessions, locationPoints } from '../db/schema/tracking.js';
import { notifications } from '../db/schema/assignments.js';
import { alerts } from '../db/schema/alerts.js';
import { retentionRuns } from '../db/schema/governance.js';
import {
  ArchiveStorageAdapter,
  buildSessionGeoJson,
  createArchiveStorageAdapter,
} from '../integrations/object-storage/archive.service.js';
import { logger } from '../config/logger.js';

export interface RetentionExecutionSummary {
  status: 'COMPLETED' | 'FAILED';
  sessionsProcessed: number;
  rowsArchived: number;
  rowsDeleted: number;
  errors: string[];
}

/**
 * Pure archive-before-delete orchestrator for a single session, testable independently of DB.
 */
export async function archiveSessionWithVerification(
  session: {
    id: string;
    complaintId: string;
    assignmentId: string;
    workerId: string;
    startedAt: Date;
    endedAt: Date | null;
    archiveKey: string | null;
  },
  points: Array<{
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    recordedAt: Date;
  }>,
  storage: ArchiveStorageAdapter,
  onVerifiedPersist: (archiveKey: string) => Promise<void>
): Promise<{ archived: boolean; deletedCount: number; archiveKey?: string; error?: string }> {
  // Idempotency guard: never re-archive an already archived session
  if (session.archiveKey) {
    return { archived: false, deletedCount: 0 };
  }

  const year = new Date(session.startedAt).getUTCFullYear();
  const key = `archives/${year}/session-${session.id}.geojson`;
  const geoJson = buildSessionGeoJson(
    {
      sessionId: session.id,
      complaintId: session.complaintId,
      assignmentId: session.assignmentId,
      workerId: session.workerId,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
    },
    points
  );

  const uploadRes = await storage.uploadAndVerify(key, JSON.stringify(geoJson));
  if (!uploadRes.verified) {
    return {
      archived: false,
      deletedCount: 0,
      error: `Upload verification failed for ${key}; raw points preserved.`,
    };
  }

  await onVerifiedPersist(key);
  return {
    archived: true,
    deletedCount: points.length,
    archiveKey: key,
  };
}

/**
 * Executes the full retention & archive job per PRD §11.6:
 * 1. Find closed eligible sessions with retentionUntil <= now and archiveKey IS NULL
 * 2. Upload simplified GeoJSON to R2/S3 & verify
 * 3. Save archiveKey and delete raw location_points ONLY after verification
 * 4. Purge expired alerts & old read notifications
 * 5. Record metrics in retention_runs
 */
export async function runLocationRetentionJob(
  storage: ArchiveStorageAdapter = createArchiveStorageAdapter()
): Promise<RetentionExecutionSummary> {
  const startedAt = new Date();
  let runRecordId: string | null = null;

  try {
    const [run] = await db
      .insert(retentionRuns)
      .values({
        jobName: 'location_archive_and_cleanup',
        startedAt,
        status: 'RUNNING',
        rowsArchived: 0,
        rowsDeleted: 0,
      })
      .returning({ id: retentionRuns.id });
    runRecordId = run.id;
  } catch {
    // Allow running in test/standby mode
  }

  let sessionsProcessed = 0;
  let rowsArchived = 0;
  let rowsDeleted = 0;
  const errors: string[] = [];

  try {
    const now = new Date();
    const eligibleSessions = await db
      .select()
      .from(locationSessions)
      .where(
        and(
          eq(locationSessions.isActive, false),
          isNull(locationSessions.archiveKey),
          lte(locationSessions.retentionUntil, now)
        )
      )
      .limit(100);

    for (const session of eligibleSessions) {
      sessionsProcessed += 1;
      try {
        const points = await db
          .select()
          .from(locationPoints)
          .where(eq(locationPoints.sessionId, session.id));

        const outcome = await archiveSessionWithVerification(
          session,
          points,
          storage,
          async (archiveKey) => {
            await db
              .update(locationSessions)
              .set({ archiveKey })
              .where(eq(locationSessions.id, session.id));

            if (points.length > 0) {
              await db.delete(locationPoints).where(eq(locationPoints.sessionId, session.id));
            }
          }
        );

        if (outcome.archived) {
          rowsArchived += 1;
          rowsDeleted += outcome.deletedCount;
        } else if (outcome.error) {
          errors.push(outcome.error);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`Session ${session.id}: ${msg}`);
      }
    }

    // Purge expired alerts and read notifications older than 60 days
    const expiredAlerts = await db
      .delete(alerts)
      .where(lte(alerts.expiresAt, now))
      .returning({ id: alerts.id });
    rowsDeleted += expiredAlerts.length;

    const notifCutoff = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
    const oldNotifs = await db
      .delete(notifications)
      .where(and(isNotNull(notifications.readAt), lte(notifications.readAt, notifCutoff)))
      .returning({ id: notifications.id });
    rowsDeleted += oldNotifs.length;

    const finalStatus = errors.length === 0 ? 'COMPLETED' : 'FAILED';
    if (runRecordId) {
      await db
        .update(retentionRuns)
        .set({
          finishedAt: new Date(),
          status: finalStatus,
          rowsArchived,
          rowsDeleted,
          errorSummary: errors.length > 0 ? errors.join('; ') : null,
        })
        .where(eq(retentionRuns.id, runRecordId));
    }

    logger.info(
      { sessionsProcessed, rowsArchived, rowsDeleted, errorCount: errors.length },
      'Retention job completed'
    );

    return {
      status: finalStatus,
      sessionsProcessed,
      rowsArchived,
      rowsDeleted,
      errors,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    errors.push(msg);

    if (runRecordId) {
      await db
        .update(retentionRuns)
        .set({
          finishedAt: new Date(),
          status: 'FAILED',
          rowsArchived,
          rowsDeleted,
          errorSummary: errors.join('; '),
        })
        .where(eq(retentionRuns.id, runRecordId))
        .catch(() => {});
    }

    return {
      status: 'FAILED',
      sessionsProcessed,
      rowsArchived,
      rowsDeleted,
      errors,
    };
  }
}
