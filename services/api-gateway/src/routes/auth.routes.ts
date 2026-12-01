import { Router } from 'express';
import { z } from 'zod';

import { changePassword, login, logout, refresh, register } from '@medcompare/auth-service';
import { getAccount, updateProfile } from '@medcompare/persistence-service';

import { authenticate } from '../middleware/auth.middleware';
import { handler, HttpError, limiter } from '../middleware/http';

export function createAuthRoutes(): Router {
  const routes = Router();
  const attempts = limiter(Number(process.env.AUTH_RATE_LIMIT ?? 30));

  const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) });
  const registerBody = credentials.extend({ fullName: z.string().trim().min(1).max(100).optional() });
  const refreshBody = z.object({ refreshToken: z.string().min(1).max(2000) });

  routes.post(
    '/auth/register',
    attempts,
    handler(async (req, res) => {
      res.status(201).json(await register(registerBody.parse(req.body)));
    })
  );

  routes.post(
    '/auth/login',
    attempts,
    handler(async (req, res) => {
      res.json(await login(credentials.parse(req.body)));
    })
  );

  routes.post(
    '/auth/refresh',
    limiter(Number(process.env.REFRESH_RATE_LIMIT ?? 120)),
    handler(async (req, res) => {
      res.json(await refresh(refreshBody.parse(req.body).refreshToken));
    })
  );

  routes.post(
    '/auth/logout',
    handler(async (req, res) => {
      await logout(refreshBody.parse(req.body).refreshToken);
      res.status(204).end();
    })
  );

  const profile = async (userId: number) => {
    const account = await getAccount(userId);
    if (!account || !account.isActive) throw new HttpError(401, 'Invalid token', 'unauthorized');
    const { isActive: _isActive, ...user } = account;
    return { user };
  };

  routes.get(
    '/auth/me',
    authenticate,
    handler(async (req, res) => {
      res.json(await profile(req.auth!.userId));
    })
  );

  routes.patch(
    '/auth/me',
    authenticate,
    handler(async (req, res) => {
      const change = z
        .object({
          fullName: z.string().trim().min(1).max(100).optional(),
          phone: z.string().trim().regex(/^[0-9+() -]{0,20}$/, 'Enter a valid phone number').optional(),
          notifyChannels: z.array(z.enum(['in_app', 'email', 'sms', 'push'])).max(4).optional()
        })
        .parse(req.body);
      await updateProfile(req.auth!.userId, change);
      res.json(await profile(req.auth!.userId));
    })
  );

  routes.post(
    '/auth/password',
    authenticate,
    attempts,
    handler(async (req, res) => {
      const input = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) }).parse(req.body);
      await changePassword(req.auth!.userId, input.currentPassword, input.newPassword);
      res.status(204).end();
    })
  );

  return routes;
}
