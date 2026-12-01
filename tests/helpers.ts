import type { Server } from 'node:http';

process.env.LOG_REQUESTS = 'false';
process.env.AUTH_RATE_LIMIT = '200';
// Tests never call the real OpenAI or Gemini APIs.
delete process.env.OPENAI_API_KEY;
delete process.env.GEMINI_API_KEY;

import { ensurePlatformAdmin } from '@medcompare/auth-service';
import { redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';
import { createApp } from '../services/api-gateway/src/index';

export const PASSWORD = 'Sup3rSecret99';

export interface Session {
  id: number;
  email: string;
  token: string;
  refreshToken: string;
}

export async function startTestApp(prefix: string) {
  const server = createApp().listen(0) as unknown as Server;
  await new Promise((resolve) => server.once('listening', resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const base = `${origin}/api/v1`;
  const emailPattern = `${prefix}-%@example.test`;
  let counter = 0;

  async function call(path: string, options: { method?: string; body?: unknown; token?: string } = {}) {
    const response = await fetch(base + path, {
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', ...(options.token ? { authorization: `Bearer ${options.token}` } : {}) },
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const text = await response.text();
    return { status: response.status, json: (text ? JSON.parse(text) : null) as any };
  }

  const session = (json: any, email: string): Session => ({ id: json.user.id, email, token: json.tokens.accessToken, refreshToken: json.tokens.refreshToken });
  const nextEmail = (label: string) => `${prefix}-${label}-${Date.now()}-${counter++}@example.test`;

  async function register(label = 'user'): Promise<Session> {
    const email = nextEmail(label);
    const { status, json } = await call('/auth/register', { body: { email, password: PASSWORD, fullName: label } });
    if (status !== 201) throw new Error(`register failed: ${status} ${JSON.stringify(json)}`);
    return session(json, email);
  }

  async function login(email: string): Promise<Session> {
    const { status, json } = await call('/auth/login', { body: { email, password: PASSWORD } });
    if (status !== 200) throw new Error(`login failed: ${status} ${JSON.stringify(json)}`);
    return session(json, email);
  }

  async function admin(): Promise<Session> {
    const email = nextEmail('admin');
    await ensurePlatformAdmin(email, PASSWORD);
    return login(email);
  }

  async function close() {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await dbPool.query('DELETE FROM analytics_events WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)', [emailPattern]);
    await dbPool.query('DELETE FROM users WHERE email LIKE $1', [emailPattern]);
    server.close();
    await dbPool.end();
    if (redisClient.isOpen) await redisClient.quit();
  }

  return { server, origin, base, call, register, login, admin, close };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;
