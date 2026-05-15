import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { logger } from './logger';

let io: Server | null = null;

export function initWebSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.WS_CORS_ORIGIN,
      methods: ['GET', 'POST'],
    },
    path: '/ws',
  });

  io.on('connection', (socket: Socket) => {
    logger.debug('WS client connected', { id: socket.id });

    socket.on('subscribe:org', (organizationId: string) => {
      socket.join(`org:${organizationId}`);
    });

    socket.on('subscribe:conversation', (conversationId: string) => {
      socket.join(`conv:${conversationId}`);
    });

    socket.on('unsubscribe:conversation', (conversationId: string) => {
      socket.leave(`conv:${conversationId}`);
    });

    socket.on('disconnect', () => {
      logger.debug('WS client disconnected', { id: socket.id });
    });
  });

  return io;
}

export function getIO(): Server {
  if (!io) throw new Error('WebSocket server not initialized');
  return io;
}

export function emitToOrg(organizationId: string, event: string, data: unknown) {
  getIO().to(`org:${organizationId}`).emit(event, data);
}

export function emitToConversation(conversationId: string, event: string, data: unknown) {
  getIO().to(`conv:${conversationId}`).emit(event, data);
}
