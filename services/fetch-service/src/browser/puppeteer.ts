import puppeteer, { type Browser, type Page } from 'puppeteer';

import { politeDelay, scraperUserAgent } from '../anti-bot/polite-delay';
import { isPathAllowed } from '../robots/robots-check';

let sharedBrowser: Browser | null = null;

// One shared headless browser; each request gets its own page. Needs Chromium (npx puppeteer browsers install chrome).
async function getBrowser(): Promise<Browser> {
  if (!sharedBrowser) {
    sharedBrowser = await puppeteer.launch({
      headless: true,
      args: process.env.PUPPETEER_NO_SANDBOX === 'true' ? ['--no-sandbox', '--disable-setuid-sandbox'] : []
    });
  }
  return sharedBrowser;
}

export async function closeBrowser(): Promise<void> {
  if (sharedBrowser) {
    await sharedBrowser.close();
    sharedBrowser = null;
  }
}

// beforeNavigate runs before the page loads, so response listeners can be attached in time. Caller closes the page.
export async function openRenderedPage(
  url: string,
  options: { timeoutMs?: number; beforeNavigate?: (page: Page) => void } = {}
): Promise<Page> {
  if (!(await isPathAllowed(url))) {
    throw new Error(`Scraping disallowed by robots.txt: ${url}`);
  }
  await politeDelay(new URL(url).host);

  const page = await (await getBrowser()).newPage();
  try {
    await page.setUserAgent(scraperUserAgent());
    options.beforeNavigate?.(page);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: options.timeoutMs ?? 15000 });
    return page;
  } catch (error) {
    await page.close();
    throw error;
  }
}
