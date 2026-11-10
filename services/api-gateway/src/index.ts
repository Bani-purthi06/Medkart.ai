import express, { type NextFunction, type Request, type Response } from 'express';

import { ZodError } from 'zod';

import { AuthError } from '@medcompare/auth-service';
import { failStuckPrescriptions } from '@medcompare/persistence-service';
import { openAiConfigured } from '@medcompare/prescription-structuring-service';
import { loadEnv } from '@medcompare/shared-config';
import { logger } from '@medcompare/shared-utils';
import { corsMiddleware } from './middleware/cors.middleware';
import { authRoutes } from './routes/auth.routes';
import { prescriptionRoutes } from './routes/prescription.routes';
import { compareRoutes } from './routes/compare.routes';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(corsMiddleware());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api-gateway' });
  });

  app.use(authRoutes);
  app.use(compareRoutes);
  app.use(prescriptionRoutes);

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof AuthError) {
      res.status(error.status).json({ message: error.message });
      return;
    }
    if (error instanceof ZodError) {
      res.status(400).json({ message: 'Invalid request', issues: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
      return;
    }
    logger.error('api gateway error', { error: error instanceof Error ? error.message : String(error) });
    res.status(500).json({ message: 'Internal server error' });
  });

  return app;
}

export async function startServer() {
  const app = createApp();
  const { gatewayPort } = loadEnv();

  const interrupted = await failStuckPrescriptions().catch(() => 0);
  if (interrupted > 0) logger.warn('marked interrupted prescriptions as failed', { count: interrupted });

  app.listen(gatewayPort, () => {
    logger.info(`api-gateway listening on port ${gatewayPort}`);
    logger.info(
      openAiConfigured()
        ? 'prescription reader: OpenAI vision (OPENAI_API_KEY found), Tesseract as fallback'
        : 'prescription reader: Tesseract OCR only (no OPENAI_API_KEY set)'
    );
  });
}
