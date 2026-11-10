import axios from 'axios';
import * as cheerio from 'cheerio';

import { politeDelay, scraperUserAgent } from '../anti-bot/polite-delay';
import { isPathAllowed } from '../robots/robots-check';

export async function fetchAndParse(url: string, timeoutMs = 10000): Promise<cheerio.CheerioAPI> {
  if (!(await isPathAllowed(url))) {
    throw new Error(`Scraping disallowed by robots.txt: ${url}`);
  }
  await politeDelay(new URL(url).host);

  const { data } = await axios.get<string>(url, {
    timeout: timeoutMs,
    responseType: 'text',
    headers: { 'User-Agent': scraperUserAgent(), Accept: 'text/html' }
  });
  return cheerio.load(data);
}
