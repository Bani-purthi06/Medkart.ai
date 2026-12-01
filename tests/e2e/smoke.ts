// Drives the real web app in a browser. Start both servers first (npm run dev:gateway, npm run dev:web), then:
//   npm run test:e2e            (set CHROME_PATH if Chrome is somewhere else, SHOTS_DIR to save screenshots)
import '../../services/api-gateway/src/load-env';

import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

import { ensurePlatformAdmin } from '@medcompare/auth-service';
import { redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';
import puppeteer from '../../services/fetch-service/node_modules/puppeteer';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const PASSWORD = 'E2ePassw0rd!';
const stamp = Date.now();
const userEmail = `e2e-user-${stamp}@example.test`;
const adminEmail = `e2e-admin-${stamp}@example.test`;
const shots = process.env.SHOTS_DIR;
const chrome =
  process.env.CHROME_PATH ??
  ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(
    (p) => existsSync(p)
  );

async function run() {
  await ensurePlatformAdmin(adminEmail, PASSWORD);
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  const problems: string[] = [];
  page.on('pageerror', (e: unknown) => problems.push(`page error: ${(e as Error).message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Failed to load resource')) problems.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url()}`);
  });

  const seen = (text: string, timeout = 20_000) =>
    page.waitForFunction((t: string) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout }, text).catch(async () => {
      const body = await page.evaluate(() => document.body.innerText.slice(0, 600));
      throw new Error(`Did not find "${text}" at ${page.url()}\n${body}`);
    });
  const click = async (selector: string, text: string) => {
    await page.waitForFunction(
      (s: string, t: string) => [...document.querySelectorAll(s)].some((e) => e.textContent?.trim().includes(t) && !(e as HTMLButtonElement).disabled),
      { timeout: 20_000 },
      selector,
      text
    );
    await page.evaluate(
      (s: string, t: string) => ([...document.querySelectorAll(s)].find((e) => e.textContent?.trim().includes(t)) as HTMLElement).click(),
      selector,
      text
    );
  };
  const type = async (selector: string, value: string) => {
    await page.waitForSelector(selector);
    await page.click(selector, { count: 3 });
    await page.type(selector, value);
  };
  const go = (route: string) => page.goto(WEB + route, { waitUntil: 'networkidle0' });
  const shot = async (name: string) => {
    if (!shots) return;
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: path.join(shots, `${name}.png`) as `${string}.png` });
  };
  const step = async (name: string, action: () => Promise<void>) => {
    await action();
    await shot(name);
    console.log(`ok  ${name}`);
  };

  try {
    await step('01-guard', async () => {
      await go('/search');
      assert.ok(page.url().endsWith('/login'), 'signed-out users are sent to login');
    });
    await step('02-register', async () => {
      await go('/register');
      await type('input[name=fullName]', 'E2E Person');
      await type('input[name=email]', userEmail);
      await type('input[name=phone]', '9876543210');
      await type('input[name=password]', PASSWORD);
      await type('input[name=confirm]', PASSWORD);
      await page.click('input[name=terms]');
      await click('button[type=submit]', 'Create');
      await page.waitForFunction(() => location.pathname === '/search', { timeout: 20_000 });
    });
    await step('03-search', async () => {
      await go('/search?q=dolo%20650');
      await seen('Paracetamol 650 Tablet');
      await seen('Prescription required');
    });
    await step('04-detail', async () => {
      await click('a', 'Paracetamol 650 Tablet');
      await seen('Go to pharmacy');
      await seen('NPPA ceiling');
      await seen('Cheaper generic substitutes');
      await seen('Used for', 5000).catch(() => undefined);
    });
    await step('05-live-stream', async () => {
      await click('button', 'Check live prices');
      await seen('Showing stored prices');
    });
    await step('06-watch', async () => {
      await click('button', 'Track price');
      await type('input[type=number]', '500');
      await click('button', 'Save target');
      await seen('Price tracking saved');
      await go('/watchlist');
      await seen('At or below target');
    });
    await step('07-alerts', async () => {
      await go('/alerts');
      await seen('Price drop:');
    });
    await step('08-refill', async () => {
      await go('/search?q=glycomet%20500');
      await click('a', 'Metformin 500 Tablet');
      await click('button', 'Refill reminder');
      await click('button', 'Save reminder');
      await seen('Refill reminder saved');
      await go('/refills');
      await seen('Every 30 days');
    });
    await step('09-interactions', async () => {
      await go('/interactions');
      await type('textarea', 'Glycomet 500, Hifenac 100');
      await click('button', 'Check');
      await seen('Drug interaction warning');
    });
    await step('10-symptom-emergency', async () => {
      await go('/symptoms');
      await type('textarea', 'chest pain and sweating');
      await type('input[type=number]', '40');
      await click('button', 'Check symptoms');
      await seen('Get medical help now');
    });
    await step('11-symptom-selfcare', async () => {
      await type('textarea', 'mild fever since morning');
      await click('button', 'Check symptoms');
      await seen('Self-care may help');
      await seen('Paracetamol 500 Tablet');
    });
    await step('12-prescription', async () => {
      await go('/prescription/upload');
      const input = await page.waitForSelector('input[type=file]');
      await (input as unknown as { uploadFile(p: string): Promise<void> }).uploadFile(path.resolve(__dirname, '../fixtures/prescription-sample.png'));
      await click('button', 'Read prescription');
      await seen('Review results', 90_000);
      await seen('Dolo 650');
      await seen('Pantocid 40');
    });
    await step('13-profile', async () => {
      await go('/profile');
      await seen('Account details');
      await click('button', 'Save profile');
      await seen('Profile saved');
    });
    await step('14-logout-login-admin', async () => {
      await click('button', 'Logout');
      await go('/login');
      await type('input[type=email]', adminEmail);
      await type('input[type=password]', PASSWORD);
      await click('button[type=submit]', 'Sign In');
      await page.waitForFunction(() => location.pathname === '/search', { timeout: 20_000 });
    });
    await step('15-admin-dashboard', async () => {
      await go('/admin/dashboard');
      await seen('Medicines tracked');
      await seen('Conversion rate');
      await seen('Price anomaly review');
    });
    await step('16-admin-catalog', async () => {
      await go('/admin/catalog');
      await seen('Glycomet 500');
    });
    await step('17-admin-users', async () => {
      await go('/admin/users');
      await seen(userEmail);
    });
    await step('18-admin-sources', async () => {
      await go('/admin/scrapers');
      await seen('Tata 1mg');
      await seen('Live fetching is off');
    });
    await step('19-org', async () => {
      await go('/org');
      await seen('Organisation portal');
    });
    await step('20-mobile', async () => {
      await page.setViewport({ width: 390, height: 840 });
      await go('/search?q=metformin');
      await seen('Metformin 500 Tablet');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `page scrolls sideways on a phone by ${overflow}px`);
    });
  } finally {
    await browser.close();
    await dbPool.query("DELETE FROM analytics_events WHERE user_id IN (SELECT id FROM users WHERE email LIKE 'e2e-%@example.test')");
    await dbPool.query("DELETE FROM users WHERE email LIKE 'e2e-%@example.test'");
    await dbPool.end();
    if (redisClient.isOpen) await redisClient.quit();
  }
  assert.deepEqual([...new Set(problems)], [], 'browser or API errors were seen');
  console.log('\nEVERY SCREEN PASSED');
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
