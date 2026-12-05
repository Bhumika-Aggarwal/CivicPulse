import { describe, it, expect } from 'vitest';
import {
  canTransitionComplaintStatus,
  validateResolutionPayload,
} from '../modules/complaints/lifecycle.js';

describe('Complaint Lifecycle State Machine & Evidence Rules', () => {
  it('prevents workers from marking complaints RESOLVED directly', () => {
    const res = canTransitionComplaintStatus('IN_PROGRESS', 'RESOLVED', 'WORKER');
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('cannot mark a complaint RESOLVED');
  });

  it('prevents citizens from performing workflow transitions', () => {
    expect(canTransitionComplaintStatus('SUBMITTED', 'ASSIGNED', 'CITIZEN').allowed).toBe(false);
    expect(canTransitionComplaintStatus('IN_PROGRESS', 'RESOLVED', 'CITIZEN').allowed).toBe(false);
  });

  it('allows valid worker lifecycle steps through SUBMITTED_FOR_VERIFICATION', () => {
    expect(canTransitionComplaintStatus('ASSIGNED', 'ACCEPTED', 'WORKER').allowed).toBe(true);
    expect(canTransitionComplaintStatus('ACCEPTED', 'ON_THE_WAY', 'WORKER').allowed).toBe(true);
    expect(canTransitionComplaintStatus('ON_THE_WAY', 'ARRIVED', 'WORKER').allowed).toBe(true);
    expect(canTransitionComplaintStatus('ARRIVED', 'IN_PROGRESS', 'WORKER').allowed).toBe(true);
    expect(
      canTransitionComplaintStatus('IN_PROGRESS', 'SUBMITTED_FOR_VERIFICATION', 'WORKER').allowed
    ).toBe(true);
  });

  it('allows supervisors to verify, reject back to IN_PROGRESS, or reopen resolved complaints', () => {
    expect(
      canTransitionComplaintStatus('SUBMITTED_FOR_VERIFICATION', 'RESOLVED', 'SUPERVISOR').allowed
    ).toBe(true);
    expect(
      canTransitionComplaintStatus('SUBMITTED_FOR_VERIFICATION', 'IN_PROGRESS', 'SUPERVISOR').allowed
    ).toBe(true);
    expect(canTransitionComplaintStatus('RESOLVED', 'REOPENED', 'SUPERVISOR').allowed).toBe(true);
    expect(canTransitionComplaintStatus('SUBMITTED', 'RESOLVED', 'SUPERVISOR').allowed).toBe(false);
  });

  it('requires valid resolution note and after-work evidence image URL', () => {
    expect(
      validateResolutionPayload({
        note: 'Short',
        evidenceUrl: 'https://res.cloudinary.com/demo/image/upload/fixed.jpg',
        publicId: 'civicpulse/evidence/fixed',
      }).valid
    ).toBe(false);

    expect(
      validateResolutionPayload({
        note: 'Patched road asphalt and repainted lane markers.',
      }).valid
    ).toBe(false);

    expect(
      validateResolutionPayload({
        note: 'Patched road asphalt and repainted lane markers.',
        evidenceUrl: 'javascript:alert(1)',
        publicId: 'bad',
      }).valid
    ).toBe(false);

    expect(
      validateResolutionPayload({
        note: 'Patched road asphalt and repainted lane markers.',
        evidenceUrl: 'https://res.cloudinary.com/demo/image/upload/fixed.jpg',
        publicId: 'civicpulse/evidence/fixed',
      }).valid
    ).toBe(true);
  });
});
