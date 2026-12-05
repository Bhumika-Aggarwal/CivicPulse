import { db } from '../../db/client.js';
import { auditLogs } from '../../db/schema/governance.js';
import { logger } from '../../config/logger.js';

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|jwt|auth|cookie|latitude|longitude|coords|rawgps)/i;

/**
 * Strips secrets, credentials, and raw GPS coordinates from audit log metadata (PRD §11.2 & §15).
 */
export function sanitizeAuditMetadata(
  metadata?: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!metadata) return null;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export async function recordAuditEvent(input: {
  actorId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const safeMetadata = sanitizeAuditMetadata(input.metadata);

  try {
    await db.insert(auditLogs).values({
      actorId: input.actorId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadata: safeMetadata,
    });
  } catch (err) {
    logger.warn(
      { action: input.action, resourceType: input.resourceType, err },
      'Failed to persist audit log entry'
    );
  }
}
