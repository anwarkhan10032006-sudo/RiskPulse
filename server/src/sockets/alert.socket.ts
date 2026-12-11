import { Role } from '@prisma/client';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { prisma } from '../config/prisma';
import { verifyToken } from '../utils/jwt';

export interface SocketAuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

const ALERTS_ROOM = 'alerts';

let ioInstance: SocketIOServer | null = null;

function extractHandshakeToken(socket: Socket): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim().length > 0) {
    return authToken.startsWith('Bearer ')
      ? authToken.slice('Bearer '.length).trim()
      : authToken.trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    const token = headerAuth.slice('Bearer '.length).trim();
    return token.length > 0 ? token : null;
  }

  return null;
}

export function initAlertSocket(io: SocketIOServer): void {
  ioInstance = io;

  io.use(async (socket, next) => {
    try {
      const token = extractHandshakeToken(socket);
      if (!token) {
        next(new Error('Authentication token is required'));
        return;
      }

      const decoded = verifyToken(token);
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        next(new Error('User account is inactive or no longer exists'));
        return;
      }

      socket.data.user = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      } satisfies SocketAuthenticatedUser;

      next();
    } catch {
      next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as SocketAuthenticatedUser | undefined;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    const roleRoom = `role:${user.role}`;
    void socket.join(ALERTS_ROOM);
    void socket.join(roleRoom);

    socket.emit('socket:connected', {
      userId: user.id,
      role: user.role,
      rooms: [ALERTS_ROOM, roleRoom],
      connectedAt: new Date().toISOString(),
    });
  });
}

export function emitAlertCreated(alert: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(ALERTS_ROOM).emit('alert:created', {
    event: 'alert:created',
    timestamp: new Date().toISOString(),
    alert,
  });
}

export function emitAlertUpdated(alert: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(ALERTS_ROOM).emit('alert:updated', {
    event: 'alert:updated',
    timestamp: new Date().toISOString(),
    alert,
  });
}

export function emitTransactionCreated(transaction: unknown): void {
  if (!ioInstance) return;
  ioInstance.to(ALERTS_ROOM).emit('transaction:created', {
    event: 'transaction:created',
    timestamp: new Date().toISOString(),
    transaction,
  });
}
