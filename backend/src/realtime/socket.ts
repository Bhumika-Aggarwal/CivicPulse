import { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { users } from '../db/schema/users.js';
import { verifyAccessToken, TokenPayload } from '../modules/auth/auth.utils.js';
import { processLocationPing, stopTrackingSession } from '../modules/tracking/tracking.service.js';
import { logger } from '../config/logger.js';
import {
  ADMIN_ALL_DEPARTMENTS_ROOM,
  canJoinDepartmentRoom,
  extractCookie,
  getDepartmentRoom,
} from './rooms.js';

const locationUpdateSchema = z.object({
  taskId: z.string().uuid('Valid taskId is required'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(5000).optional(),
  timestamp: z.number().optional(),
});

const joinRoomSchema = z.object({
  departmentId: z.string().uuid().optional().nullable(),
});

interface AuthenticatedSocket extends Socket {
  data: {
    user?: TokenPayload;
    activeTaskId?: string;
  };
}

export function initializeSocketGateway(io: Server): void {
  // Handshake Authentication Middleware (PRD §7.5)
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const authHeader = socket.handshake.headers.authorization;
      const bearerToken =
        typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : undefined;

      const token =
        (typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined) ||
        bearerToken ||
        extractCookie(socket.handshake.headers.cookie, 'access_token');

      if (!token) {
        logger.warn({ socketId: socket.id }, 'Socket handshake rejected: missing authentication token');
        next(new Error('UNAUTHORIZED: Authentication token required'));
        return;
      }

      const payload = verifyAccessToken(token);
      if (!payload) {
        logger.warn({ socketId: socket.id }, 'Socket handshake rejected: invalid or expired token');
        next(new Error('UNAUTHORIZED: Invalid or expired token'));
        return;
      }

      // Verify live user active status in DB (PRD §6.1 & §7.5: disabled users cannot use sockets)
      const [dbUser] = await db
        .select({
          id: users.id,
          role: users.role,
          departmentId: users.departmentId,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.id, payload.userId))
        .limit(1);

      if (!dbUser || !dbUser.isActive) {
        logger.warn({ userId: payload.userId }, 'Socket handshake rejected: user inactive or missing');
        next(new Error('FORBIDDEN: Account is inactive or disabled'));
        return;
      }

      socket.data.user = {
        userId: dbUser.id,
        email: payload.email,
        role: dbUser.role as TokenPayload['role'],
        departmentId: dbUser.departmentId,
      };

      next();
    } catch (error) {
      logger.error({ error }, 'Socket handshake authentication error');
      next(new Error('UNAUTHORIZED: Authentication check failed'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    const user = socket.data.user!;
    logger.info({ socketId: socket.id, userId: user.userId, role: user.role }, 'Authenticated socket connected');

    // Auto-join authorized supervisor/admin room if applicable
    if (user.role === 'SUPERVISOR' && user.departmentId) {
      socket.join(getDepartmentRoom(user.departmentId));
    } else if (user.role === 'ADMIN') {
      socket.join(ADMIN_ALL_DEPARTMENTS_ROOM);
    }

    // Explicit room join request with server-side authorization check
    socket.on('join:department', (rawPayload: unknown, ack?: (res: unknown) => void) => {
      const parsed = joinRoomSchema.safeParse(rawPayload || {});
      const requestedDept = parsed.success ? parsed.data.departmentId : undefined;
      const decision = canJoinDepartmentRoom(user, requestedDept);

      if (!decision.allowed || !decision.roomName) {
        logger.warn(
          { userId: user.userId, role: user.role, requestedDept, reason: decision.reason },
          'Unauthorized socket room join rejected'
        );
        if (ack) ack({ success: false, error: { code: 'FORBIDDEN', message: decision.reason } });
        return;
      }

      socket.join(decision.roomName);
      if (ack) ack({ success: true, room: decision.roomName });
    });

    // Worker live location publish event
    socket.on('location:update', async (rawPayload: unknown, ack?: (res: unknown) => void) => {
      if (user.role !== 'WORKER') {
        logger.warn({ userId: user.userId, role: user.role }, 'Non-worker attempted to publish location');
        if (ack) ack({ success: false, error: { code: 'FORBIDDEN', message: 'Only workers may publish location.' } });
        return;
      }

      const parsed = locationUpdateSchema.safeParse(rawPayload);
      if (!parsed.success) {
        if (ack) ack({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid location payload.' } });
        return;
      }

      try {
        const result = await processLocationPing(user.userId, parsed.data);
        if (!result.ok) {
          if (ack) ack({ success: false, error: { code: result.code, message: result.message } });
          return;
        }

        socket.data.activeTaskId = parsed.data.taskId;

        // Broadcast ONLY to authorized supervisor department room & admin room (NEVER citizens)
        io.to(getDepartmentRoom(result.departmentId))
          .to(ADMIN_ALL_DEPARTMENTS_ROOM)
          .emit('worker:location', {
            ...result.livePosition,
            isStale: false,
            secondsSinceUpdate: 0,
          });

        if (ack) {
          ack({
            success: true,
            persisted: result.persisted,
            persistReason: result.persistReason,
            nearTarget: result.nearTarget,
            distanceToTargetMeters: result.distanceToTargetMeters,
          });
        }
      } catch (error) {
        logger.error({ error, userId: user.userId }, 'Failed processing socket location update');
        if (ack) ack({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Location processing failed.' } });
      }
    });

    // Worker explicit socket tracking stop notification
    socket.on('tracking:stop', async (rawPayload: { taskId?: string }) => {
      if (user.role !== 'WORKER') return;
      const taskId = rawPayload?.taskId || socket.data.activeTaskId;
      if (!taskId) return;

      try {
        const stopped = await stopTrackingSession(user.userId, taskId);
        socket.data.activeTaskId = undefined;
        if (stopped.departmentId) {
          io.to(getDepartmentRoom(stopped.departmentId))
            .to(ADMIN_ALL_DEPARTMENTS_ROOM)
            .emit('worker:tracking_stopped', { workerId: user.userId, taskId });
        }
      } catch (error) {
        logger.error({ error, userId: user.userId }, 'Error stopping tracking on socket event');
      }
    });

    socket.on('disconnect', () => {
      logger.info({ socketId: socket.id, userId: user.userId }, 'Socket disconnected');
    });
  });
}
