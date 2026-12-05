export type ComplaintStatus =
  | 'SUBMITTED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'SUBMITTED_FOR_VERIFICATION'
  | 'RESOLVED'
  | 'REJECTED'
  | 'REOPENED'
  | 'CANCELLED';

export type UserRole = 'CITIZEN' | 'WORKER' | 'SUPERVISOR' | 'ADMIN';

const WORKER_STATUS_TRANSITIONS: Record<string, string[]> = {
  ASSIGNED: ['ACCEPTED'],
  ACCEPTED: ['ON_THE_WAY', 'ARRIVED', 'IN_PROGRESS'],
  ON_THE_WAY: ['ARRIVED', 'IN_PROGRESS'],
  ARRIVED: ['IN_PROGRESS'],
  IN_PROGRESS: ['SUBMITTED_FOR_VERIFICATION'],
};

const AUTHORITY_STATUS_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ['ASSIGNED', 'REJECTED', 'CANCELLED'],
  ASSIGNED: ['ASSIGNED'], // reassignment
  REOPENED: ['ASSIGNED'],
  SUBMITTED_FOR_VERIFICATION: ['RESOLVED', 'IN_PROGRESS'],
  RESOLVED: ['REOPENED'],
};

/**
 * Pure domain transition validator per PRD §6.4 - §6.6.
 * Prevents workers from closing/resolving complaints and enforces strict lifecycle steps.
 */
export function canTransitionComplaintStatus(
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus,
  actorRole: UserRole
): { allowed: boolean; reason?: string } {
  if (actorRole === 'CITIZEN') {
    return { allowed: false, reason: 'Citizens cannot modify workflow statuses directly.' };
  }

  if (actorRole === 'WORKER') {
    if (toStatus === 'RESOLVED') {
      return {
        allowed: false,
        reason: 'Workers cannot mark a complaint RESOLVED. Submit for supervisor verification instead.',
      };
    }
    const permitted = WORKER_STATUS_TRANSITIONS[fromStatus] || [];
    if (!permitted.includes(toStatus)) {
      return {
        allowed: false,
        reason: `Worker cannot transition complaint from ${fromStatus} to ${toStatus}.`,
      };
    }
    return { allowed: true };
  }

  // SUPERVISOR or ADMIN
  const permitted = AUTHORITY_STATUS_TRANSITIONS[fromStatus] || [];
  if (!permitted.includes(toStatus)) {
    return {
      allowed: false,
      reason: `Authority cannot transition complaint from ${fromStatus} to ${toStatus}.`,
    };
  }
  return { allowed: true };
}

/**
 * Validates worker resolution evidence submission requirements (PRD §6.5).
 */
export function validateResolutionPayload(input: {
  note?: string;
  evidenceUrl?: string;
  publicId?: string;
}): { valid: boolean; reason?: string } {
  const note = input.note?.trim() || '';
  if (note.length < 10) {
    return { valid: false, reason: 'Resolution note must be at least 10 characters.' };
  }
  if (!input.evidenceUrl || !input.publicId) {
    return {
      valid: false,
      reason: 'At least one after-work evidence photo is required before submitting for verification.',
    };
  }
  try {
    const parsed = new URL(input.evidenceUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { valid: false, reason: 'Evidence URL must use HTTP or HTTPS.' };
    }
  } catch {
    return { valid: false, reason: 'Evidence URL is invalid.' };
  }
  return { valid: true };
}
