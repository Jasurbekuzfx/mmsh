import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';

let ioInstance: SocketIOServer | null = null;
const onlineSockets = new Map<string, Set<string>>(); // userId -> Set<socketId>

export const SOCKET_EVENTS = {
  CARGO_CREATED: 'cargo:created',
  CARGO_UPDATED: 'cargo:updated',
  CARGO_CLOSED: 'cargo:closed',
  REMINDER_TRIGGERED: 'reminder:triggered',
  SETTINGS_UPDATED: 'settings:updated',
  USER_ONLINE: 'user:online',
  USER_OFFLINE: 'user:offline',
} as const;

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  ioInstance = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      credentials: true,
    },
    pingInterval: 25000,
    pingTimeout: 60000,
  });

  ioInstance.on('connection', (socket: Socket) => {
    const userId = socket.handshake.auth?.userId as string | undefined;
    const clientType = (socket.handshake.auth?.clientType as string | undefined) || 'board';

    if (clientType === 'board') {
      socket.join('board');
    } else if (clientType === 'admin') {
      socket.join('admin');
      socket.join('board');
    } else if (clientType === 'miniapp') {
      socket.join('miniapp');
    }

    if (userId) {
      let set = onlineSockets.get(userId);
      const wasOffline = !set || set.size === 0;
      if (!set) {
        set = new Set();
        onlineSockets.set(userId, set);
      }
      set.add(socket.id);

      if (wasOffline) {
        prisma.user
          .update({
            where: { id: userId },
            data: { isOnline: true, lastSeenAt: new Date() },
            select: { id: true, firstName: true, lastName: true, role: true },
          })
          .then((user) => {
            ioInstance?.emit(SOCKET_EVENTS.USER_ONLINE, {
              userId: user.id,
              name: `${user.firstName} ${user.lastName ?? ''}`.trim(),
              role: user.role,
              timestamp: new Date().toISOString(),
            });
          })
          .catch(() => {});
      }
    }

    socket.on('disconnect', () => {
      if (userId) {
        const set = onlineSockets.get(userId);
        if (set) {
          set.delete(socket.id);
          if (set.size === 0) {
            onlineSockets.delete(userId);
            prisma.user
              .update({
                where: { id: userId },
                data: { isOnline: false, lastSeenAt: new Date() },
                select: { id: true, firstName: true, lastName: true },
              })
              .then((user) => {
                ioInstance?.emit(SOCKET_EVENTS.USER_OFFLINE, {
                  userId: user.id,
                  name: `${user.firstName} ${user.lastName ?? ''}`.trim(),
                  timestamp: new Date().toISOString(),
                });
              })
              .catch(() => {});
          }
        }
      }
    });
  });

  return ioInstance;
}

export function getIO(): SocketIOServer {
  if (!ioInstance) {
    throw new Error('Socket.IO has not been initialized');
  }
  return ioInstance;
}

export function emitEvent(event: string, payload: unknown): void {
  if (ioInstance) {
    ioInstance.emit(event, payload);
  }
}
