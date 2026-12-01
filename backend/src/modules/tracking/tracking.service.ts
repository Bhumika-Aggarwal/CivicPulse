import { eq, and } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { complaints } from '../../db/schema/complaints.js';
import { assignments } from '../../db/schema/assignments.js';
import { users } from '../../db/schema/users.js';
import { locationSessions, locationPoints } from '../../db/schema/tracking.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import {
  ANTI_CHATTER_MIN_INTERVAL_MS,
  haversineDistanceMeters,
  inMemoryLivePositions,
  lastPersistedPoints,
  lastSocketPingAt,
  LiveWorkerPosition,
  shouldPersistLocationPoint,
  validateCoordinates,
} from './tracking.utils.js';

const ACTIVE_TRACKABLE_STATUSES = ['ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'];
const ARRIVAL_SUGGESTION_RADIUS_METERS = 75;

export async function startTrackingSession(
  workerId: string,
  taskId: string,
  coords?: { latitude: number; longitude: number; accuracyM?: number }
) {
  // 1. Verify worker owns assignment and complaint is in an active status
  const [taskRow] = await db
    .select({
      assignmentId: assignments.id,
      assignmentStatus: assignments.status,
      complaintId: complaints.id,
      complaintNumber: complaints.complaintNumber,
      complaintStatus: complaints.status,
      departmentId: complaints.departmentId,
      complaintLat: complaints.latitude,
      complaintLng: complaints.longitude,
      workerName: users.fullName,
    })
    .from(assignments)
    .innerJoin(complaints, eq(assignments.complaintId, complaints.id))
    .innerJoin(users, eq(assignments.workerId, users.id))
    .where(and(eq(assignments.id, taskId), eq(assignments.workerId, workerId)))
    .limit(1);

  if (!taskRow) {
    return { ok: false as const, status: 404, code: 'NOT_FOUND', message: 'Assigned task not found.' };
  }

  if (
    taskRow.assignmentStatus !== 'ACCEPTED' ||
    !ACTIVE_TRACKABLE_STATUSES.includes(taskRow.complaintStatus)
  ) {
    return {
      ok: false as const,
      status: 400,
      code: 'TASK_NOT_ACTIVE',
      message: 'Location sharing is permitted only after accepting an active task.',
    };
  }

  if (coords) {
    const check = validateCoordinates(coords.latitude, coords.longitude, coords.accuracyM);
    if (!check.valid) {
      return { ok: false as const, status: 400, code: 'INVALID_COORDINATES', message: check.reason! };
    }
  }

  // 2. Close any previous dangling active sessions for this worker
  await db
    .update(locationSessions)
    .set({ isActive: false, endedAt: new Date() })
    .where(and(eq(locationSessions.workerId, workerId), eq(locationSessions.isActive, true)));

  // 3. Create new active tracking session
  const retentionUntil = new Date(Date.now() + env.LOCATION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const [session] = await db
    .insert(locationSessions)
    .values({
      complaintId: taskRow.complaintId,
      assignmentId: taskRow.assignmentId,
      workerId,
      isActive: true,
      startLatitude: coords?.latitude ?? null,
      startLongitude: coords?.longitude ?? null,
      retentionUntil,
    })
    .returning();

  // 4. Persist key start point if coordinates provided
  if (coords) {
    await db.insert(locationPoints).values({
      sessionId: session.id,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracyM: coords.accuracyM ?? null,
      recordedAt: new Date(),
    });

    const nowMs = Date.now();
    lastPersistedPoints.set(session.id, {
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracyM: coords.accuracyM ?? null,
      timestampMs: nowMs,
    });

    const livePos: LiveWorkerPosition = {
      workerId,
      workerName: taskRow.workerName,
      departmentId: taskRow.departmentId,
      taskId: taskRow.assignmentId,
      complaintId: taskRow.complaintId,
      complaintNumber: taskRow.complaintNumber,
      sessionId: session.id,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracyM: coords.accuracyM ?? null,
      complaintStatus: taskRow.complaintStatus,
      updatedAt: nowMs,
    };
    inMemoryLivePositions.set(workerId, livePos);
  }

  logger.info({ workerId, taskId, sessionId: session.id }, 'Location tracking session started');

  return {
    ok: true as const,
    session,
    departmentId: taskRow.departmentId,
  };
}

export async function stopTrackingSession(
  workerId: string,
  taskId: string,
  coords?: { latitude: number; longitude: number; accuracyM?: number }
) {
  const [activeSession] = await db
    .select({
      sessionId: locationSessions.id,
      complaintId: locationSessions.complaintId,
      departmentId: complaints.departmentId,
    })
    .from(locationSessions)
    .innerJoin(complaints, eq(locationSessions.complaintId, complaints.id))
    .where(
      and(
        eq(locationSessions.workerId, workerId),
        eq(locationSessions.assignmentId, taskId),
        eq(locationSessions.isActive, true)
      )
    )
    .limit(1);

  inMemoryLivePositions.delete(workerId);
  lastSocketPingAt.delete(workerId);

  if (!activeSession) {
    return { ok: true as const, ended: false, departmentId: null };
  }

  const endCheck = coords ? validateCoordinates(coords.latitude, coords.longitude, coords.accuracyM) : { valid: false };
  const validCoords = endCheck.valid ? coords : undefined;

  await db
    .update(locationSessions)
    .set({
      isActive: false,
      endedAt: new Date(),
      endLatitude: validCoords?.latitude ?? null,
      endLongitude: validCoords?.longitude ?? null,
    })
    .where(eq(locationSessions.id, activeSession.sessionId));

  // Always persist key stop point if coordinates are valid
  if (validCoords) {
    await db.insert(locationPoints).values({
      sessionId: activeSession.sessionId,
      latitude: validCoords.latitude,
      longitude: validCoords.longitude,
      accuracyM: validCoords.accuracyM ?? null,
      recordedAt: new Date(),
    });
  }

  lastPersistedPoints.delete(activeSession.sessionId);
  logger.info({ workerId, taskId, sessionId: activeSession.sessionId }, 'Location tracking session stopped');

  return {
    ok: true as const,
    ended: true,
    sessionId: activeSession.sessionId,
    departmentId: activeSession.departmentId,
  };
}

export async function getActiveTrackingStatus(workerId: string, taskId: string) {
  const [activeSession] = await db
    .select()
    .from(locationSessions)
    .where(
      and(
        eq(locationSessions.workerId, workerId),
        eq(locationSessions.assignmentId, taskId),
        eq(locationSessions.isActive, true)
      )
    )
    .limit(1);

  return {
    isTracking: Boolean(activeSession),
    session: activeSession || null,
    latestPosition: inMemoryLivePositions.get(workerId) || null,
  };
}

export async function processLocationPing(
  workerId: string,
  payload: {
    taskId: string;
    latitude: number;
    longitude: number;
    accuracyM?: number;
    timestamp?: number;
  }
) {
  const nowMs = Date.now();

  // 1. Validate coordinates and accuracy
  const check = validateCoordinates(payload.latitude, payload.longitude, payload.accuracyM);
  if (!check.valid) {
    return { ok: false as const, code: 'INVALID_COORDINATES', message: check.reason! };
  }

  // 2. Rate-limit excessive ping bursts from client (anti-chatter < 2.5s)
  const lastPing = lastSocketPingAt.get(workerId) || 0;
  if (nowMs - lastPing < 2500) {
    return { ok: false as const, code: 'RATE_LIMITED', message: 'Location ping rate exceeded.' };
  }
  lastSocketPingAt.set(workerId, nowMs);

  // 3. Verify active session & active assignment
  const [sessionRow] = await db
    .select({
      sessionId: locationSessions.id,
      complaintId: complaints.id,
      complaintNumber: complaints.complaintNumber,
      complaintStatus: complaints.status,
      departmentId: complaints.departmentId,
      complaintLat: complaints.latitude,
      complaintLng: complaints.longitude,
      workerName: users.fullName,
      workerActive: users.isActive,
    })
    .from(locationSessions)
    .innerJoin(assignments, eq(locationSessions.assignmentId, assignments.id))
    .innerJoin(complaints, eq(locationSessions.complaintId, complaints.id))
    .innerJoin(users, eq(locationSessions.workerId, users.id))
    .where(
      and(
        eq(locationSessions.workerId, workerId),
        eq(locationSessions.assignmentId, payload.taskId),
        eq(locationSessions.isActive, true)
      )
    )
    .limit(1);

  if (!sessionRow || !sessionRow.workerActive || !ACTIVE_TRACKABLE_STATUSES.includes(sessionRow.complaintStatus)) {
    inMemoryLivePositions.delete(workerId);
    return {
      ok: false as const,
      code: 'NO_ACTIVE_SESSION',
      message: 'Tracking is not active for this task.',
    };
  }

  // 4. Update in-memory latest position (never writes every ping to DB!)
  const livePos: LiveWorkerPosition = {
    workerId,
    workerName: sessionRow.workerName,
    departmentId: sessionRow.departmentId,
    taskId: payload.taskId,
    complaintId: sessionRow.complaintId,
    complaintNumber: sessionRow.complaintNumber,
    sessionId: sessionRow.sessionId,
    latitude: payload.latitude,
    longitude: payload.longitude,
    accuracyM: payload.accuracyM ?? null,
    complaintStatus: sessionRow.complaintStatus,
    updatedAt: nowMs,
  };
  inMemoryLivePositions.set(workerId, livePos);

  // 5. Server-side persistence throttling decision
  const currentPoint = {
    latitude: payload.latitude,
    longitude: payload.longitude,
    accuracyM: payload.accuracyM ?? null,
    timestampMs: nowMs,
  };
  const lastPersisted = lastPersistedPoints.get(sessionRow.sessionId);

  const decision = shouldPersistLocationPoint(lastPersisted, currentPoint, {
    minIntervalMs: ANTI_CHATTER_MIN_INTERVAL_MS,
    persistIntervalMs: env.LOCATION_PERSIST_INTERVAL_MS,
    persistDistanceMeters: env.LOCATION_PERSIST_DISTANCE_METERS,
  });

  if (decision.persist) {
    await db.insert(locationPoints).values({
      sessionId: sessionRow.sessionId,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracyM: payload.accuracyM ?? null,
      recordedAt: new Date(nowMs),
    });
    lastPersistedPoints.set(sessionRow.sessionId, currentPoint);
  }

  // 6. Optional geofence arrival prompt (suggestion only per PRD §7.6)
  const distanceToTargetMeters = Math.round(
    haversineDistanceMeters(
      payload.latitude,
      payload.longitude,
      sessionRow.complaintLat,
      sessionRow.complaintLng
    )
  );
  const nearTarget =
    sessionRow.complaintStatus === 'ON_THE_WAY' &&
    distanceToTargetMeters <= ARRIVAL_SUGGESTION_RADIUS_METERS &&
    (payload.accuracyM === undefined || payload.accuracyM <= 100);

  return {
    ok: true as const,
    departmentId: sessionRow.departmentId,
    livePosition: livePos,
    persisted: decision.persist,
    persistReason: decision.reason,
    nearTarget,
    distanceToTargetMeters,
  };
}
