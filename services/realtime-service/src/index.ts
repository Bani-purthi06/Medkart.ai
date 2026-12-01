import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';

import { logger } from '@medcompare/shared-utils';

export type StreamEvent = { type: string } & Record<string, unknown>;

export interface StreamOptions<User> {
  path: string;
  // Browser pages allowed to connect; requests without an Origin (non-browser clients) are allowed.
  allowedOrigins: string[];
  authenticate: (token: string) => User;
  handle: (user: User, message: Record<string, unknown>, emit: (event: StreamEvent) => void) => Promise<void>;
  authTimeoutMs?: number;
}

const MAX_REQUESTS_PER_CONNECTION = 20;

// Protocol: first {type:"auth", token}, then {type:"compare", ...}. The token is never put in the URL (it would be logged).
export function attachStreamServer<User>(server: Server, options: StreamOptions<User>): WebSocketServer {
  const wss = new WebSocketServer({
    server,
    path: options.path,
    maxPayload: 8 * 1024,
    verifyClient: ({ origin }: { origin?: string }) => !origin || options.allowedOrigins.includes(origin)
  });

  wss.on('connection', (socket: WebSocket) => {
    let user: User | null = null;
    let busy = false;
    let requests = 0;
    const emit = (event: StreamEvent) => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(event));
    };
    const timer = setTimeout(() => socket.close(4401, 'authentication timeout'), options.authTimeoutMs ?? 5000);

    socket.on('close', () => clearTimeout(timer));
    socket.on('error', (error) => logger.warn('stream socket error', { error: error.message }));
    socket.on('message', async (data) => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(String(data));
      } catch {
        emit({ type: 'error', message: 'Messages must be JSON' });
        return;
      }

      if (!user) {
        try {
          if (message.type !== 'auth') throw new Error('auth required');
          user = options.authenticate(String(message.token));
          clearTimeout(timer);
          emit({ type: 'ready' });
        } catch {
          socket.close(4401, 'unauthorised');
        }
        return;
      }

      if (busy) return emit({ type: 'error', message: 'A request is already running' });
      if (++requests > MAX_REQUESTS_PER_CONNECTION) return socket.close(4429, 'too many requests');
      busy = true;
      try {
        await options.handle(user, message, emit);
      } catch (error) {
        logger.error('stream request failed', { error: error instanceof Error ? error.message : String(error) });
        emit({ type: 'error', message: 'Could not complete the request' });
      } finally {
        busy = false;
      }
    });
  });

  return wss;
}
