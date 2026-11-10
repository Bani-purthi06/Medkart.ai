import axios from 'axios';

import { scraperUserAgent } from '../anti-bot/polite-delay';

interface Rule {
  allow: boolean;
  pattern: RegExp;
  length: number;
}

type RobotsPolicy = { kind: 'allow-all' } | { kind: 'deny-all' } | { kind: 'rules'; rules: Rule[] };
export type FetchText = (url: string) => Promise<{ status: number; body: string }>;

const AGENT_TOKEN = 'medkartbot';
const CACHE_TTL_MS = 60 * 60 * 1000;
const cache = new Map<string, { at: number; policy: RobotsPolicy }>();

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + (escaped.endsWith('\\$') ? escaped.slice(0, -2) + '$' : escaped));
}

export function parseRobots(body: string): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;

  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && current) {
      lastWasAgent = false;
      if (value) current.rules.push({ allow: field === 'allow', pattern: patternToRegex(value), length: value.length });
    } else {
      lastWasAgent = false;
    }
  }

  const specific = groups.filter((g) => g.agents.some((a) => a !== '*' && AGENT_TOKEN.includes(a)));
  const chosen = specific.length > 0 ? specific : groups.filter((g) => g.agents.includes('*'));
  return chosen.flatMap((g) => g.rules);
}

// Longest matching rule wins; a tie goes to Allow. No matching rule means allowed.
export function isAllowedByRules(rules: Rule[], pathAndQuery: string): boolean {
  let best: Rule | null = null;
  for (const rule of rules) {
    if (rule.pattern.test(pathAndQuery) && (!best || rule.length > best.length || (rule.length === best.length && rule.allow))) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

const defaultFetch: FetchText = async (url) => {
  const response = await axios.get<string>(url, {
    timeout: 5000,
    responseType: 'text',
    headers: { 'User-Agent': scraperUserAgent() },
    validateStatus: () => true
  });
  return { status: response.status, body: typeof response.data === 'string' ? response.data : '' };
};

async function loadPolicy(origin: string, fetchText: FetchText): Promise<RobotsPolicy> {
  const hit = cache.get(origin);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.policy;

  let policy: RobotsPolicy;
  try {
    const { status, body } = await fetchText(`${origin}/robots.txt`);
    if (status >= 200 && status < 300) policy = { kind: 'rules', rules: parseRobots(body) };
    else if (status === 404 || status === 410) policy = { kind: 'allow-all' };
    else return { kind: 'deny-all' };
  } catch {
    return { kind: 'deny-all' };
  }
  cache.set(origin, { at: Date.now(), policy });
  return policy;
}

// If robots.txt cannot be read (network error, 5xx, 401/403) we do not scrape.
export async function isPathAllowed(url: string, fetchText: FetchText = defaultFetch): Promise<boolean> {
  const parsed = new URL(url);
  const policy = await loadPolicy(parsed.origin, fetchText);
  if (policy.kind === 'allow-all') return true;
  if (policy.kind === 'deny-all') return false;
  return isAllowedByRules(policy.rules, parsed.pathname + parsed.search);
}

export function clearRobotsCache(): void {
  cache.clear();
}
