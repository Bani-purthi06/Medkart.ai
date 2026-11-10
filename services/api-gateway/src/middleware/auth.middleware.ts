import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { AuthError, hasRole, verifyAccessToken, type AuthContext } from '@medcompare/auth-service';
import type { Role } from '@medcompare/shared-types';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      // Org the request is scoped to; null means "all orgs" (platform admins only).
      tenantOrgId?: number | null;
    }
  }
}

export const authenticate: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(new AuthError('Missing bearer token', 401));
    return;
  }

  try {
    req.auth = verifyAccessToken(header.slice('Bearer '.length));
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(...allowed: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new AuthError('Not authenticated', 401));
    } else if (!hasRole(req.auth.role, allowed)) {
      next(new AuthError('Forbidden', 403));
    } else {
      next();
    }
  };
}

// Org admins are pinned to their own org (any ?orgId is ignored); platform admins may pick one or see all.
export const tenantScope: RequestHandler = (req, _res, next) => {
  const auth = req.auth;
  if (!auth) {
    next(new AuthError('Not authenticated', 401));
    return;
  }

  if (auth.role === 'org_admin') {
    if (auth.orgId === null) {
      next(new AuthError('Forbidden', 403));
      return;
    }
    req.tenantOrgId = auth.orgId;
  } else if (auth.role === 'platform_admin') {
    const requested = Number(req.query.orgId);
    req.tenantOrgId = Number.isInteger(requested) && requested > 0 ? requested : null;
  } else {
    next(new AuthError('Forbidden', 403));
    return;
  }
  next();
};
