import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';
import { haversineDistanceMeters } from '../../modules/tracking/tracking.utils.js';

export interface RoutePointRecord {
  latitude: number;
  longitude: number;
  accuracyM?: number | null;
  recordedAt: Date | string;
}

export interface ArchiveUploadResult {
  verified: boolean;
  key: string;
  etag?: string;
  bytes: number;
  isDemoMode: boolean;
}

export interface ArchiveStorageAdapter {
  uploadAndVerify(key: string, jsonPayload: string): Promise<ArchiveUploadResult>;
  createSignedDownloadUrl(key: string, expiresInSeconds?: number): Promise<string | null>;
}

/**
 * Simplifies GPS breadcrumbs by distance while always retaining start & end anchor points (PRD §11.6).
 */
export function simplifyRoutePoints(
  points: RoutePointRecord[],
  minSpacingMeters = 20
): RoutePointRecord[] {
  if (points.length <= 2) return points;

  const simplified: RoutePointRecord[] = [points[0]];
  let lastKept = points[0];

  for (let i = 1; i < points.length - 1; i += 1) {
    const candidate = points[i];
    const dist = haversineDistanceMeters(
      lastKept.latitude,
      lastKept.longitude,
      candidate.latitude,
      candidate.longitude
    );
    if (dist >= minSpacingMeters) {
      simplified.push(candidate);
      lastKept = candidate;
    }
  }

  simplified.push(points[points.length - 1]);
  return simplified;
}

export function buildSessionGeoJson(
  meta: {
    sessionId: string;
    complaintId: string;
    assignmentId: string;
    workerId: string;
    startedAt: Date | string;
    endedAt: Date | string | null;
  },
  points: RoutePointRecord[]
) {
  const simplified = simplifyRoutePoints(points);
  const coordinates = simplified.map((p) => [p.longitude, p.latitude]);

  return {
    type: 'FeatureCollection',
    properties: {
      sessionId: meta.sessionId,
      complaintId: meta.complaintId,
      assignmentId: meta.assignmentId,
      workerId: meta.workerId,
      startedAt: meta.startedAt,
      endedAt: meta.endedAt,
      rawPointCount: points.length,
      simplifiedPointCount: simplified.length,
    },
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates,
        },
        properties: {
          timestamps: simplified.map((p) =>
            typeof p.recordedAt === 'string' ? p.recordedAt : p.recordedAt.toISOString()
          ),
        },
      },
    ],
  };
}

const demoMemoryArchives = new Map<string, string>();

export function isS3Configured(): boolean {
  return Boolean(
    env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
  );
}

export function createArchiveStorageAdapter(): ArchiveStorageAdapter {
  if (!isS3Configured()) {
    return {
      async uploadAndVerify(key: string, jsonPayload: string): Promise<ArchiveUploadResult> {
        demoMemoryArchives.set(key, jsonPayload);
        const exists = demoMemoryArchives.has(key);
        return {
          verified: exists,
          key,
          etag: `demo-${Buffer.byteLength(jsonPayload, 'utf8')}`,
          bytes: Buffer.byteLength(jsonPayload, 'utf8'),
          isDemoMode: true,
        };
      },
      async createSignedDownloadUrl(key: string): Promise<string | null> {
        if (!demoMemoryArchives.has(key)) return null;
        return `https://demo-r2-archive.local/${encodeURIComponent(key)}?signed=demo`;
      },
    };
  }

  const client = new S3Client({
    region: env.S3_REGION || 'auto',
    endpoint: env.S3_ENDPOINT,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    },
  });

  const bucket = env.S3_BUCKET!;

  return {
    async uploadAndVerify(key: string, jsonPayload: string): Promise<ArchiveUploadResult> {
      const bytes = Buffer.byteLength(jsonPayload, 'utf8');
      const putRes = await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: jsonPayload,
          ContentType: 'application/geo+json',
        })
      );

      // Explicitly verify object exists via HeadObject before deleting DB rows (PRD §11.6)
      const headRes = await client.send(
        new HeadObjectCommand({
          Bucket: bucket,
          Key: key,
        })
      );

      return {
        verified: Boolean(headRes.ETag || putRes.ETag),
        key,
        etag: headRes.ETag || putRes.ETag,
        bytes,
        isDemoMode: false,
      };
    },
    async createSignedDownloadUrl(key: string, expiresInSeconds = 300): Promise<string> {
      const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
      return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
    },
  };
}
