import { TokenPayload } from '../modules/auth/auth.utils.js';

export const ADMIN_ALL_DEPARTMENTS_ROOM = 'room:dept:all';

export function getDepartmentRoom(departmentId: string): string {
  return `room:dept:${departmentId}`;
}

/**
 * Authorizes whether an authenticated socket user may subscribe to a department tracking room.
 * Per PRD §4 & §7.5:
 * - CITIZEN and WORKER roles are strictly rejected from department tracking rooms.
 * - SUPERVISOR may join only their assigned department room.
 * - ADMIN may join any department room or the global 'all' room.
 */
export function canJoinDepartmentRoom(
  user: TokenPayload | undefined,
  requestedDepartmentId?: string | null
): { allowed: boolean; roomName?: string; reason?: string } {
  if (!user) {
    return { allowed: false, reason: 'Unauthenticated socket user.' };
  }

  if (user.role === 'CITIZEN' || user.role === 'WORKER') {
    return { allowed: false, reason: `Role ${user.role} is not permitted to monitor live worker rooms.` };
  }

  if (user.role === 'ADMIN') {
    const roomName = requestedDepartmentId
      ? getDepartmentRoom(requestedDepartmentId)
      : ADMIN_ALL_DEPARTMENTS_ROOM;
    return { allowed: true, roomName };
  }

  if (user.role === 'SUPERVISOR') {
    if (!user.departmentId) {
      return { allowed: false, reason: 'Supervisor has no assigned department scope.' };
    }
    if (requestedDepartmentId && requestedDepartmentId !== user.departmentId) {
      return { allowed: false, reason: 'Supervisor cannot subscribe to another department.' };
    }
    return { allowed: true, roomName: getDepartmentRoom(user.departmentId) };
  }

  return { allowed: false, reason: 'Unsupported role.' };
}

/**
 * Extracts a named cookie from a raw HTTP Cookie header string.
 */
export function extractCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const cookies = cookieHeader.split(';');
  for (const part of cookies) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) {
      return decodeURIComponent(v.join('='));
    }
  }
  return undefined;
}
