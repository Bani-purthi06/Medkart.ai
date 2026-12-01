import express, { Router } from 'express';
import helmet from 'helmet';

import { startAlertScheduler } from '@medcompare/alerts-service';
import { redisClient } from '@medcompare/cache-service';
import { closeBrowser } from '@medcompare/fetch-service';
import { renderMetrics, requestObserver } from '@medcompare/observability-service';
import { dbPool, failStuckPrescriptions } from '@medcompare/persistence-service';
import { configuredImageStructurer } from '@medcompare/prescription-structuring-service';
import { loadEnv } from '@medcompare/shared-config';
import { logger } from '@medcompare/shared-utils';

import { allowedOrigins, corsMiddleware } from './middleware/cors.middleware';
import { errorHandler, limiter } from './middleware/http';
import { attachCompareStream } from './orchestrators/stream';
import { adminRoutes, orgRoutes } from './routes/admin.routes';
import { createAuthRoutes } from './routes/auth.routes';
import { compareRoutes } from './routes/compare.routes';
import { conditionRoutes } from './routes/condition.routes';
import { engagementRoutes } from './routes/engagement.routes';
import { medicineRoutes } from './routes/medicines.routes';
import { createPrescriptionRoutes } from './routes/prescription.routes';

export const API_PREFIX = '/api/v1';

async function dependencyStatus() {
  const check = async (probe: () => Promise<unknown>) =>
    probe().then(
      () => 'ok' as const,
      () => 'down' as const
    );
  return {
    database: await check(() => dbPool.query('SELECT 1')),
    redis: await check(async () => {
      if (!redisClient.isOpen) await redisClient.connect();
      await redisClient.ping();
    })
  };
}

export function createApp() {
  const app = express();
  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0));
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(requestObserver());
  app.use(corsMiddleware());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api-gateway' });
  });

  app.get('/ready', (_req, res, next) => {
    dependencyStatus()
      .then((status) => {
        const ready = status.database === 'ok';
        res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', ...status });
      })
      .catch(next);
  });

  // Open in development; in production it needs METRICS_TOKEN.
  app.get('/metrics', (req, res) => {
    const token = process.env.METRICS_TOKEN;
    const allowed = token ? req.headers.authorization === `Bearer ${token}` : process.env.NODE_ENV !== 'production';
    if (!allowed) {
      res.status(404).end();
      return;
    }
    res.type('text/plain').send(renderMetrics());
  });

  const api = Router();
  api.use(limiter(Number(process.env.API_RATE_LIMIT ?? 600)));
  api.use(createAuthRoutes());
  api.use(compareRoutes);
  api.use(medicineRoutes);
  api.use(createPrescriptionRoutes());
  api.use(conditionRoutes);
  api.use(engagementRoutes);
  api.use(orgRoutes);
  api.use(adminRoutes);
  app.use(API_PREFIX, api);

  app.use((req, res) => {
    const message = `No route for ${req.method} ${req.path}`;
    res.status(404).json({ error: { code: 'not_found', message }, message });
  });
  app.use(errorHandler);
  return app;
}

export async function startServer() {
  const app = createApp();
  const { gatewayPort } = loadEnv();

  const interrupted = await failStuckPrescriptions().catch(() => 0);
  if (interrupted > 0) logger.warn('marked interrupted prescriptions as failed', { count: interrupted });

  const server = app.listen(gatewayPort, () => {
    logger.info(`api-gateway listening on port ${gatewayPort}`);
    const reader = configuredImageStructurer();
    logger.info(
      reader
        ? `prescription reader: ${reader.name} vision, Tesseract as fallback`
        : 'prescription reader: Tesseract OCR only (no GEMINI_API_KEY or OPENAI_API_KEY set)'
    );
  });
  const stream = attachCompareStream(server, allowedOrigins());
  const minutes = Number(process.env.ALERT_INTERVAL_MINUTES ?? 15);
  const stopScheduler = minutes > 0 ? startAlertScheduler(minutes * 60_000) : () => undefined;

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    logger.info('shutting down', { signal });
    stopScheduler();
    stream.clients.forEach((client) => client.close(1001, 'server restarting'));
    stream.close();
    server.close(async () => {
      await Promise.allSettled([dbPool.end(), redisClient.isOpen ? redisClient.quit() : Promise.resolve(), closeBrowser()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}
