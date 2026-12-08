import { io, Socket } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

export const SOCKET_EVENTS = {
  CARGO_CREATED: 'cargo:created',
  CARGO_UPDATED: 'cargo:updated',
  CARGO_CLOSED: 'cargo:closed',
  REMINDER_TRIGGERED: 'reminder:triggered',
  SETTINGS_UPDATED: 'settings:updated',
  USER_ONLINE: 'user:online',
  USER_OFFLINE: 'user:offline',
  CARGO_SPOTLIGHT_REQUEST: 'cargo:spotlight:request',
  CARGO_SPOTLIGHT_STARTED: 'cargo:spotlight:started',
  CARGO_SPOTLIGHT_ENDED: 'cargo:spotlight:ended',
} as const;

export function createSocket(clientType: 'board' | 'admin' | 'miniapp', userId?: string): Socket {
  return io(SOCKET_URL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1500,
    reconnectionAttempts: Infinity,
    auth: {
      clientType,
      userId,
    },
  });
}
