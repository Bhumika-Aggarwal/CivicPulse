import { describe, it, expect } from 'vitest';
import {
  ADMIN_ALL_DEPARTMENTS_ROOM,
  canJoinDepartmentRoom,
  extractCookie,
  getDepartmentRoom,
} from '../realtime/rooms.js';

describe('Socket.IO Room Authorization & Security', () => {
  const deptA = '11111111-1111-1111-1111-111111111111';
  const deptB = '22222222-2222-2222-2222-222222222222';

  it('rejects unauthenticated, citizen, and worker sockets from supervisor tracking rooms', () => {
    expect(canJoinDepartmentRoom(undefined, deptA).allowed).toBe(false);

    expect(
      canJoinDepartmentRoom({ userId: 'u1', email: 'c@test.local', role: 'CITIZEN' }, deptA).allowed
    ).toBe(false);

    expect(
      canJoinDepartmentRoom({ userId: 'u2', email: 'w@test.local', role: 'WORKER' }, deptA).allowed
    ).toBe(false);
  });

  it('scopes supervisors strictly to their own department', () => {
    const supA = {
      userId: 's1',
      email: 'supA@test.local',
      role: 'SUPERVISOR' as const,
      departmentId: deptA,
    };

    expect(canJoinDepartmentRoom(supA, deptA)).toEqual({
      allowed: true,
      roomName: getDepartmentRoom(deptA),
    });

    // Supervisor A cannot spy on Department B
    expect(canJoinDepartmentRoom(supA, deptB).allowed).toBe(false);
  });

  it('allows ADMIN to join specific department rooms or global tracking room', () => {
    const admin = {
      userId: 'a1',
      email: 'admin@test.local',
      role: 'ADMIN' as const,
    };

    expect(canJoinDepartmentRoom(admin)).toEqual({
      allowed: true,
      roomName: ADMIN_ALL_DEPARTMENTS_ROOM,
    });

    expect(canJoinDepartmentRoom(admin, deptB)).toEqual({
      allowed: true,
      roomName: getDepartmentRoom(deptB),
    });
  });

  it('extracts access_token cleanly from Cookie headers', () => {
    const cookie = 'foo=bar; access_token=jwt.token.value; refresh_token=abc';
    expect(extractCookie(cookie, 'access_token')).toBe('jwt.token.value');
    expect(extractCookie(cookie, 'missing')).toBeUndefined();
  });
});
