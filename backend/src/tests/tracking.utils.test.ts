import { describe, it, expect } from 'vitest';
import {
  haversineDistanceMeters,
  validateCoordinates,
  shouldPersistLocationPoint,
} from '../modules/tracking/tracking.utils.js';

describe('Location Tracking & Throttling Utilities', () => {
  const defaultConfig = {
    minIntervalMs: 4000,
    persistIntervalMs: 30000,
    persistDistanceMeters: 25,
  };

  it('computes realistic Haversine distances in meters', () => {
    // ~111m per 0.001 degree latitude
    const d = haversineDistanceMeters(12.9716, 77.5946, 12.9726, 77.5946);
    expect(d).toBeGreaterThan(105);
    expect(d).toBeLessThan(118);

    const zero = haversineDistanceMeters(12.9716, 77.5946, 12.9716, 77.5946);
    expect(zero).toBe(0);
  });

  it('validates coordinate ranges and rejects impossible or Null Island coordinates', () => {
    expect(validateCoordinates(12.9716, 77.5946, 15).valid).toBe(true);
    expect(validateCoordinates(95, 77.5946).valid).toBe(false);
    expect(validateCoordinates(12.9716, -185).valid).toBe(false);
    expect(validateCoordinates(0, 0).valid).toBe(false);
    expect(validateCoordinates(12.9716, 77.5946, -5).valid).toBe(false);
    expect(validateCoordinates(12.9716, 77.5946, 8000).valid).toBe(false);
  });

  it('enforces server-side throttle: skips 5s pings without >=25m movement or >=30s elapsed', () => {
    const t0 = 1_700_000_000_000;
    const initial = { latitude: 12.9716, longitude: 77.5946, timestampMs: t0 };

    // Initial point always persists
    expect(shouldPersistLocationPoint(undefined, initial, defaultConfig)).toEqual({
      persist: true,
      reason: 'initial_point',
    });

    // Ping 2s later: anti-chatter blocks even if moved
    const chatter = { latitude: 12.9725, longitude: 77.5946, timestampMs: t0 + 2000 };
    expect(shouldPersistLocationPoint(initial, chatter, defaultConfig)).toEqual({
      persist: false,
      reason: 'anti_chatter',
    });

    // Ping 5s later with only ~3m movement: throttled (no DB write!)
    const minorMove = { latitude: 12.971625, longitude: 77.5946, timestampMs: t0 + 5000 };
    expect(shouldPersistLocationPoint(initial, minorMove, defaultConfig)).toEqual({
      persist: false,
      reason: 'throttled',
    });

    // Ping 5s later with ~55m movement: persists via distance_threshold
    const bigMove = { latitude: 12.9721, longitude: 77.5946, timestampMs: t0 + 5000 };
    expect(shouldPersistLocationPoint(initial, bigMove, defaultConfig)).toEqual({
      persist: true,
      reason: 'distance_threshold',
    });

    // Ping 31s later with 0m movement: persists via time_interval
    const timeElapsed = { latitude: 12.9716, longitude: 77.5946, timestampMs: t0 + 31000 };
    expect(shouldPersistLocationPoint(initial, timeElapsed, defaultConfig)).toEqual({
      persist: true,
      reason: 'time_interval',
    });

    // Key event always persists immediately
    expect(shouldPersistLocationPoint(initial, chatter, defaultConfig, true)).toEqual({
      persist: true,
      reason: 'key_event',
    });
  });
});
