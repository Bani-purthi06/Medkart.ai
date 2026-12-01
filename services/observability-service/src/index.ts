// Request ids, access logs and Prometheus-format metrics.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { logger } from '@medcompare/shared-utils';

interface Series {
  count: number;
  seconds: number;
  buckets: number[];
}

const BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 15];
const series = new Map<string, Series>();

export function recordRequest(method: string, route: string, status: number, seconds: number): void {
  const key = `method="${method}",route="${route.replace(/["\\\n]/g, '')}",status="${status}"`;
  const entry = series.get(key) ?? { count: 0, seconds: 0, buckets: BUCKETS.map(() => 0) };
  entry.count++;
  entry.seconds += seconds;
  BUCKETS.forEach((limit, i) => {
    if (seconds <= limit) entry.buckets[i]++;
  });
  series.set(key, entry);
}

export function renderMetrics(): string {
  const lines = ['# TYPE http_request_duration_seconds histogram'];
  for (const [labels, s] of series) {
    BUCKETS.forEach((limit, i) => lines.push(`http_request_duration_seconds_bucket{${labels},le="${limit}"} ${s.buckets[i]}`));
    lines.push(`http_request_duration_seconds_bucket{${labels},le="+Inf"} ${s.count}`);
    lines.push(`http_request_duration_seconds_sum{${labels}} ${s.seconds.toFixed(4)}`);
    lines.push(`http_request_duration_seconds_count{${labels}} ${s.count}`);
  }
  lines.push('# TYPE process_uptime_seconds gauge', `process_uptime_seconds ${Math.round(process.uptime())}`);
  lines.push('# TYPE process_resident_memory_bytes gauge', `process_resident_memory_bytes ${process.memoryUsage().rss}`);
  return lines.join('\n') + '\n';
}

type Request = IncomingMessage & { requestId?: string; route?: { path?: unknown }; baseUrl?: string };

// Express-compatible. Logs the route pattern rather than the URL, so medicine searches and ids stay out of logs.
export function requestObserver() {
  return (req: Request, res: ServerResponse, next: () => void) => {
    const started = process.hrtime.bigint();
    const incoming = req.headers['x-request-id'];
    req.requestId = typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
    res.setHeader('x-request-id', req.requestId);
    res.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - started) / 1e9;
      const route = typeof req.route?.path === 'string' ? `${req.baseUrl ?? ''}${req.route.path}` : 'unmatched';
      recordRequest(req.method ?? 'GET', route, res.statusCode, seconds);
      if (process.env.LOG_REQUESTS !== 'false') {
        logger.info('request', { requestId: req.requestId, method: req.method, route, status: res.statusCode, ms: Math.round(seconds * 1000) });
      }
    });
    next();
  };
}
