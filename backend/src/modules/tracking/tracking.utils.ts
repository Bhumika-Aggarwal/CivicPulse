export interface CoordinatePoint {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  timestampMs: number;
}

export interface ThrottleConfig {
  minIntervalMs: number;
  persistIntervalMs: number;
  persistDistanceMeters: number;
}

export interface LiveWorkerPosition {
  workerId: string;
  workerName: string;
  departmentId: string;
  taskId: string;
  complaintId: string;
  complaintNumber: string;
  sessionId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  complaintStatus: string;
  updatedAt: number;
}

export const STALE_WORKER_THRESHOLD_MS = 20000;
export const ANTI_CHATTER_MIN_INTERVAL_MS = 4000;

/**
 * Computes great-circle distance in meters using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

/**
 * Validates geographic coordinate bounds and GPS accuracy.
 */
export function validateCoordinates(
  latitude: number,
  longitude: number,
  accuracyM?: number | null
): { valid: boolean; reason?: string } {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { valid: false, reason: 'Latitude must be between -90 and 90.' };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { valid: false, reason: 'Longitude must be between -180 and 180.' };
  }
  if (latitude === 0 && longitude === 0) {
    return { valid: false, reason: 'Null Island (0, 0) coordinates are rejected.' };
  }
  if (accuracyM !== undefined && accuracyM !== null) {
    if (!Number.isFinite(accuracyM) || accuracyM < 0 || accuracyM > 5000) {
      return { valid: false, reason: 'GPS accuracy must be between 0 and 5000 meters.' };
    }
  }
  return { valid: true };
}

/**
 * Decides whether a GPS ping should be persisted to PostgreSQL per PRD §7.3.
 */
export function shouldPersistLocationPoint(
  lastPersisted: CoordinatePoint | undefined,
  current: CoordinatePoint,
  config: ThrottleConfig,
  isKeyEvent = false
): {
  persist: boolean;
  reason: 'key_event' | 'initial_point' | 'time_interval' | 'distance_threshold' | 'anti_chatter' | 'throttled';
} {
  if (isKeyEvent) {
    return { persist: true, reason: 'key_event' };
  }

  if (!lastPersisted) {
    return { persist: true, reason: 'initial_point' };
  }

  const elapsedMs = current.timestampMs - lastPersisted.timestampMs;
  if (elapsedMs < config.minIntervalMs) {
    return { persist: false, reason: 'anti_chatter' };
  }

  if (elapsedMs >= config.persistIntervalMs) {
    return { persist: true, reason: 'time_interval' };
  }

  const distance = haversineDistanceMeters(
    lastPersisted.latitude,
    lastPersisted.longitude,
    current.latitude,
    current.longitude
  );

  if (distance >= config.persistDistanceMeters) {
    return { persist: true, reason: 'distance_threshold' };
  }

  return { persist: false, reason: 'throttled' };
}

// Ephemeral in-memory stores for single-instance MVP (PRD §7.2 & §10.5)
export const inMemoryLivePositions = new Map<string, LiveWorkerPosition>();
export const lastPersistedPoints = new Map<string, CoordinatePoint>();
export const lastSocketPingAt = new Map<string, number>();

export function getScopedLiveWorkers(departmentId?: string | null) {
  const now = Date.now();
  const results: Array<LiveWorkerPosition & { isStale: boolean; secondsSinceUpdate: number }> = [];

  for (const pos of inMemoryLivePositions.values()) {
    if (departmentId && pos.departmentId !== departmentId) {
      continue;
    }
    const elapsedMs = Math.max(0, now - pos.updatedAt);
    results.push({
      ...pos,
      isStale: elapsedMs > STALE_WORKER_THRESHOLD_MS,
      secondsSinceUpdate: Math.round(elapsedMs / 1000),
    });
  }

  return results;
}
