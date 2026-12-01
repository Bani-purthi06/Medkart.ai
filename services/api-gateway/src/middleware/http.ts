import type { NextFunction, Request, RequestHandler, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z, ZodError } from 'zod';

import { AuthError } from '@medcompare/auth-service';
import { getAccount } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = 'error'
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`, 'not_found');

export function handler(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

export const idParam = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

// A malformed id in the path is simply something that does not exist.
export function pathId(req: Request, name = 'id', what = 'Resource'): number {
  const parsed = idParam.safeParse(req.params[name]);
  if (!parsed.success) throw notFound(what);
  return parsed.data;
}

export const limiter = (limit: number, windowMs = 15 * 60 * 1000) =>
  rateLimit({ windowMs, limit, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many requests, try again later' } });

// For privileged routes the token is not enough: a demoted or deactivated account loses access at once.
export const requireCurrentAccount = handlerNext(async (req) => {
  const account = req.auth ? await getAccount(req.auth.userId) : null;
  if (!account || !account.isActive) throw new AuthError('Forbidden', 403);
  req.auth = { userId: account.id, role: account.role, orgId: account.orgId };
});

function handlerNext(fn: (req: Request) => Promise<void>): RequestHandler {
  return (req, _res, next) => {
    fn(req).then(() => next(), next);
  };
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req as Request & { requestId?: string }).requestId;
  const send = (status: number, code: string, message: string, extra: object = {}) => {
    res.status(status).json({ error: { code, message, requestId }, message, ...extra });
  };

  if (error instanceof AuthError) {
    send(error.status, error.status === 403 ? 'forbidden' : error.status === 401 ? 'unauthorized' : 'auth_error', error.message);
  } else if (error instanceof ZodError) {
    send(400, 'invalid_request', 'Invalid request', { issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
  } else if (error instanceof HttpError) {
    send(error.status, error.code, error.message);
  } else if ((error as { type?: string }).type === 'entity.parse.failed') {
    send(400, 'invalid_json', 'Request body is not valid JSON');
  } else if ((error as { type?: string }).type === 'entity.too.large') {
    send(413, 'too_large', 'Request body is too large');
  } else if ((error as { code?: string }).code === '23505') {
    send(409, 'conflict', 'That already exists');
  } else if ((error as { code?: string }).code === '23503') {
    send(400, 'invalid_reference', 'A referenced record does not exist');
  } else {
    logger.error('api gateway error', { requestId, error: error instanceof Error ? error.message : String(error) });
    send(500, 'internal_error', 'Internal server error');
  }
}
