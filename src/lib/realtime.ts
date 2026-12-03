'use client';

import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_URL } from './config';
import { ApiError } from './api';

type Ack<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

/**
 * The live connection to the API (Socket.io), signed in with the session token. Reconnects on its own;
 * screens reload their data on every (re)connect, since events sent while offline are not replayed.
 */
export function useRealtime(token: string | null): { socket: Socket | null; connected: boolean } {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) return;
    const next = io(API_URL, { auth: { token }, transports: ['websocket'] });
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    next.on('connect', onConnect);
    next.on('disconnect', onDisconnect);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the socket is created here and handed to the screen
    setSocket(next);
    return () => {
      next.off('connect', onConnect);
      next.off('disconnect', onDisconnect);
      next.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [token]);

  return { socket, connected };
}

/** Sends a client event and resolves with the server's answer, or throws its error. */
export async function send<T>(socket: Socket | null, event: string, payload: unknown): Promise<T> {
  if (!socket?.connected) throw new ApiError(0, 'NETWORK_ERROR', 'Reconnecting to the saloon. Try again in a moment.');
  let reply: Ack<T>;
  try {
    reply = (await socket.timeout(8_000).emitWithAck(event, payload)) as Ack<T>;
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'The saloon did not answer. Try again.');
  }
  if (!reply.ok) throw new ApiError(400, reply.error.code, reply.error.message);
  return reply.data;
}

export const clientId = () => crypto.randomUUID();
