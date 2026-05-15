'use client';

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

const WS_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

// Singleton socket shared across the inbox
let _socket: Socket | null = null;
let _refs = 0;

function getSocket(): Socket {
  if (!_socket) {
    _socket = io(WS_URL, {
      path: '/ws',
      transports: ['websocket'],
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });
  }
  return _socket;
}

export type SocketListener = <T>(event: string, handler: (data: T) => void) => () => void;

export function useInboxSocket(organizationId: string) {
  const socketRef = useRef<Socket | null>(null);
  const activeConvRef = useRef<string | null>(null);

  useEffect(() => {
    _refs++;
    const socket = getSocket();
    socketRef.current = socket;

    if (organizationId) socket.emit('subscribe:org', organizationId);

    return () => {
      _refs--;
      if (_refs === 0 && _socket) {
        _socket.disconnect();
        _socket = null;
      }
    };
  }, [organizationId]);

  const on: SocketListener = useCallback((event, handler) => {
    const socket = socketRef.current;
    if (!socket) return () => {};
    // Cast needed because socket.io types are strict on event generics
    socket.on(event, handler as Parameters<typeof socket.on>[1]);
    return () => socket.off(event, handler as Parameters<typeof socket.off>[1]);
  }, []);

  const subscribeConversation = useCallback((conversationId: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    // Unsubscribe previous if different
    if (activeConvRef.current && activeConvRef.current !== conversationId) {
      socket.emit('unsubscribe:conversation', activeConvRef.current);
    }
    socket.emit('subscribe:conversation', conversationId);
    activeConvRef.current = conversationId;
  }, []);

  const unsubscribeConversation = useCallback((conversationId: string) => {
    socketRef.current?.emit('unsubscribe:conversation', conversationId);
    if (activeConvRef.current === conversationId) activeConvRef.current = null;
  }, []);

  return { on, subscribeConversation, unsubscribeConversation };
}
