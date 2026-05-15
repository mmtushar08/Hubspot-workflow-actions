'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

const WS_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

let sharedSocket: Socket | null = null;
let refCount = 0;

function getSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(WS_URL, { path: '/ws', transports: ['websocket'] });
  }
  return sharedSocket;
}

export function useWebSocket(organizationId: string) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    refCount++;
    const socket = getSocket();
    socketRef.current = socket;

    if (organizationId) {
      socket.emit('subscribe:org', organizationId);
    }

    return () => {
      refCount--;
      if (refCount === 0 && sharedSocket) {
        sharedSocket.disconnect();
        sharedSocket = null;
      }
    };
  }, [organizationId]);

  const on = useCallback(<T>(event: string, handler: (data: T) => void) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }, []);

  const subscribeConversation = useCallback((conversationId: string) => {
    socketRef.current?.emit('subscribe:conversation', conversationId);
    return () => socketRef.current?.emit('unsubscribe:conversation', conversationId);
  }, []);

  return { on, subscribeConversation };
}
