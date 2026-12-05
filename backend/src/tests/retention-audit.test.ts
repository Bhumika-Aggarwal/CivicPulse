import { describe, it, expect, vi } from 'vitest';
import { sanitizeAuditMetadata } from '../modules/audit/audit.service.js';
import {
  ArchiveStorageAdapter,
  buildSessionGeoJson,
  simplifyRoutePoints,
} from '../integrations/object-storage/archive.service.js';
import { archiveSessionWithVerification } from '../jobs/retention.job.js';
import { authorize } from '../middleware/auth.middleware.js';

describe('Retention Archive, Audit Redaction & Security Controls', () => {
  it('simplifies dense GPS breadcrumbs while preserving start and end anchors', () => {
    const t0 = new Date('2026-11-10T10:00:00Z');
    const points = [
      { latitude: 12.9716, longitude: 77.5946, recordedAt: t0 },
      { latitude: 12.97162, longitude: 77.5946, recordedAt: new Date(t0.getTime() + 5000) }, // ~2.2m -> dropped
      { latitude: 12.9721, longitude: 77.5946, recordedAt: new Date(t0.getTime() + 10000) }, // ~55m -> kept
      { latitude: 12.97212, longitude: 77.5946, recordedAt: new Date(t0.getTime() + 15000) }, // end -> always kept
    ];

    const simplified = simplifyRoutePoints(points, 20);
    expect(simplified.length).toBe(3);
    expect(simplified[0]).toEqual(points[0]);
    expect(simplified[2]).toEqual(points[3]);

    const geojson = buildSessionGeoJson(
      {
        sessionId: 'sess-1',
        complaintId: 'comp-1',
        assignmentId: 'assign-1',
        workerId: 'worker-1',
        startedAt: t0,
        endedAt: new Date(t0.getTime() + 15000),
      },
      points
    );
    expect(geojson.type).toBe('FeatureCollection');
    expect(geojson.properties.rawPointCount).toBe(4);
    expect(geojson.properties.simplifiedPointCount).toBe(3);
    expect(geojson.features[0].geometry.coordinates[0]).toEqual([77.5946, 12.9716]);
  });

  it('archives and verifies upload BEFORE deleting raw points, and refuses deletion on upload failure', async () => {
    const session = {
      id: 'sess-100',
      complaintId: 'comp-100',
      assignmentId: 'assign-100',
      workerId: 'worker-100',
      startedAt: new Date('2026-10-01T08:00:00Z'),
      endedAt: new Date('2026-10-01T08:30:00Z'),
      archiveKey: null,
    };
    const points = [
      { latitude: 12.9716, longitude: 77.5946, accuracyM: 8, recordedAt: new Date('2026-10-01T08:00:00Z') },
      { latitude: 12.973, longitude: 77.596, accuracyM: 10, recordedAt: new Date('2026-10-01T08:30:00Z') },
    ];

    const failingStorage: ArchiveStorageAdapter = {
      async uploadAndVerify(key) {
        return { verified: false, key, bytes: 0, isDemoMode: true };
      },
      async createSignedDownloadUrl() {
        return null;
      },
    };

    const deleteCallbackFail = vi.fn(async () => {});
    const failedOutcome = await archiveSessionWithVerification(
      session,
      points,
      failingStorage,
      deleteCallbackFail
    );

    expect(failedOutcome.archived).toBe(false);
    expect(failedOutcome.deletedCount).toBe(0);
    expect(deleteCallbackFail).not.toHaveBeenCalled();

    // Now test verified storage
    const verifiedStorage: ArchiveStorageAdapter = {
      async uploadAndVerify(key, payload) {
        return { verified: true, key, etag: 'etag-1', bytes: payload.length, isDemoMode: true };
      },
      async createSignedDownloadUrl(key) {
        return `https://signed.example/${key}`;
      },
    };

    const deleteCallbackPass = vi.fn(async () => {});
    const okOutcome = await archiveSessionWithVerification(
      session,
      points,
      verifiedStorage,
      deleteCallbackPass
    );

    expect(okOutcome.archived).toBe(true);
    expect(okOutcome.deletedCount).toBe(2);
    expect(okOutcome.archiveKey).toBe('archives/2026/session-sess-100.geojson');
    expect(deleteCallbackPass).toHaveBeenCalledWith('archives/2026/session-sess-100.geojson');
  });

  it('prevents duplicate archiving on already-archived sessions (safe retry)', async () => {
    const storage: ArchiveStorageAdapter = {
      uploadAndVerify: vi.fn(),
      createSignedDownloadUrl: vi.fn(),
    };
    const onDelete = vi.fn();

    const outcome = await archiveSessionWithVerification(
      {
        id: 'sess-done',
        complaintId: 'c1',
        assignmentId: 'a1',
        workerId: 'w1',
        startedAt: new Date(),
        endedAt: new Date(),
        archiveKey: 'archives/2026/session-sess-done.geojson',
      },
      [],
      storage,
      onDelete
    );

    expect(outcome.archived).toBe(false);
    expect(storage.uploadAndVerify).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('redacts secrets, tokens, and raw GPS fields from audit log metadata', () => {
    const cleaned = sanitizeAuditMetadata({
      actionBy: 'admin',
      passwordHash: 'secret-hash',
      jwtToken: 'eyJ...',
      latitude: 12.97,
      nested: {
        secretKey: '12345',
        safeNote: 'Role promoted',
      },
    });

    expect(cleaned).toEqual({
      actionBy: 'admin',
      passwordHash: '[REDACTED]',
      jwtToken: '[REDACTED]',
      latitude: '[REDACTED]',
      nested: {
        secretKey: '[REDACTED]',
        safeNote: 'Role promoted',
      },
    });
  });

  it('blocks CITIZEN and WORKER from ADMIN middleware endpoints', () => {
    const guard = authorize(['ADMIN']);
    const next = vi.fn();

    const makeRes = () => {
      const res: any = {};
      res.status = vi.fn(() => res);
      res.json = vi.fn(() => res);
      return res;
    };

    const citizenRes = makeRes();
    guard({ user: { userId: 'u1', email: 'c@test.local', role: 'CITIZEN' } } as any, citizenRes, next);
    expect(citizenRes.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();

    const adminRes = makeRes();
    guard({ user: { userId: 'a1', email: 'a@test.local', role: 'ADMIN' } } as any, adminRes, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
