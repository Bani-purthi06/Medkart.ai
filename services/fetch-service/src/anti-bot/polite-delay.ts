const lastRequestAt = new Map<string, number>();

export function scraperUserAgent(): string {
  return process.env.SCRAPER_USER_AGENT ?? 'MedkartBot/1.0 (price comparison)';
}

// Keeps requests to one site spaced out (with a little jitter) so we never hammer it, even when callers run in parallel.
export async function politeDelay(
  host: string,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => number = Date.now
): Promise<number> {
  const minGapMs = Number(process.env.SCRAPER_MIN_DELAY_MS ?? 2000);
  const jitter = Math.random() * minGapMs * 0.25;
  const wait = Math.max(0, (lastRequestAt.get(host) ?? 0) + minGapMs + jitter - now());
  lastRequestAt.set(host, now() + wait);
  if (wait > 0) await sleep(wait);
  return wait;
}
