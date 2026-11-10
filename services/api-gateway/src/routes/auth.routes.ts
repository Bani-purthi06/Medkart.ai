import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { getCurrentUser, login, logout, refresh, register } from '@medcompare/auth-service';

import { authenticate } from '../middleware/auth.middleware';

export const authRoutes = Router();

authRoutes.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts, try again later' }
  })
);

const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(200) });
const registerBody = credentials.extend({ fullName: z.string().trim().min(1).max(100).optional() });
const refreshBody = z.object({ refreshToken: z.string().min(1) });

function handler(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

authRoutes.post(
  '/auth/register',
  handler(async (req, res) => {
    res.status(201).json(await register(registerBody.parse(req.body)));
  })
);

authRoutes.post(
  '/auth/login',
  handler(async (req, res) => {
    res.json(await login(credentials.parse(req.body)));
  })
);

authRoutes.post(
  '/auth/refresh',
  handler(async (req, res) => {
    res.json(await refresh(refreshBody.parse(req.body).refreshToken));
  })
);

authRoutes.post(
  '/auth/logout',
  handler(async (req, res) => {
    await logout(refreshBody.parse(req.body).refreshToken);
    res.status(204).end();
  })
);

authRoutes.get(
  '/auth/me',
  authenticate,
  handler(async (req, res) => {
    res.json({ user: await getCurrentUser(req.auth!.userId) });
  })
);
