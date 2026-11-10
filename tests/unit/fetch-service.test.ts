import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as cheerio from '../../services/fetch-service/node_modules/cheerio';

import { politeDelay } from '../../services/fetch-service/src/anti-bot/polite-delay';
import { extractApolloListings } from '../../services/fetch-service/src/connectors/apollo247/apollo247.scraper';
import { parsePrice, toScrapedPrice } from '../../services/fetch-service/src/connectors/mapper';
import { parseOnemgListings } from '../../services/fetch-service/src/connectors/onemg/onemg.scraper';
import type { Connector, ScrapedPrice } from '../../services/fetch-service/src/connectors/types';
import { clearRobotsCache, isAllowedByRules, isPathAllowed, parseRobots } from '../../services/fetch-service/src/robots/robots-check';
import { pickListing, refreshPricesWith } from '../../services/fetch-service/src/scheduler/refresh';

const ROBOTS = `
User-agent: *
Disallow: /search
Allow: /search/public
Disallow: /private/*.pdf$

User-agent: MedkartBot
Disallow: /blocked
`;

test('robots: the group that names our bot replaces the wildcard group', () => {
  const rules = parseRobots(ROBOTS);
  assert.equal(isAllowedByRules(rules, '/blocked/x'), false);
  assert.equal(isAllowedByRules(rules, '/search?q=a'), true, 'wildcard rules do not apply once our own group exists');
});

test('robots: wildcard group, longest match wins, $ anchors the end', () => {
  const rules = parseRobots(ROBOTS.split('User-agent: MedkartBot')[0]);
  assert.equal(isAllowedByRules(rules, '/search?q=a'), false);
  assert.equal(isAllowedByRules(rules, '/search/public/a'), true);
  assert.equal(isAllowedByRules(rules, '/private/x.pdf'), false);
  assert.equal(isAllowedByRules(rules, '/private/x.pdf?v=1'), true);
  assert.equal(isAllowedByRules(rules, '/home'), true);
});

test('robots: missing file allows; unreadable file or errors forbid', async () => {
  clearRobotsCache();
  assert.equal(await isPathAllowed('https://a.test/x', async () => ({ status: 404, body: '' })), true);
  assert.equal(await isPathAllowed('https://b.test/x', async () => ({ status: 200, body: 'User-agent: *\nDisallow: /' })), false);
  assert.equal(await isPathAllowed('https://c.test/x', async () => ({ status: 503, body: '' })), false);
  assert.equal(await isPathAllowed('https://d.test/x', async () => ({ status: 403, body: '' })), false);
  assert.equal(await isPathAllowed('https://e.test/x', async () => { throw new Error('offline'); }), false);
});

test('politeDelay: same site is spaced out and queued, other sites are not delayed', async () => {
  process.env.SCRAPER_MIN_DELAY_MS = '1000';
  const sleeps: number[] = [];
  const now = () => 1_000_000;
  const sleep = async (ms: number) => void sleeps.push(ms);

  assert.equal(await politeDelay('one.test', sleep, now), 0);
  const second = await politeDelay('one.test', sleep, now);
  const third = await politeDelay('one.test', sleep, now);
  assert.ok(second >= 1000, `second wait ${second}`);
  assert.ok(third >= 2000, `third wait ${third} should queue behind the second`);
  assert.equal(await politeDelay('two.test', sleep, now), 0);
  delete process.env.SCRAPER_MIN_DELAY_MS;
});

test('parsePrice / toScrapedPrice: rupee text, thousands separators, junk', () => {
  assert.equal(parsePrice('₹1,234.50'), 1234.5);
  assert.equal(parsePrice('Rs. 52'), 52);
  assert.equal(parsePrice(120), 120);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice('₹0'), null);
  assert.equal(parsePrice('out of stock'), null);
  assert.equal(toScrapedPrice({ productName: 'X', price: null, packSize: null, sourceUrl: 'u' }), null);
  assert.deepEqual(toScrapedPrice({ productName: 'X', price: '₹52', packSize: '10s', sourceUrl: 'u' }), {
    productName: 'X', sellingPrice: 52, mrp: 52, packSize: '10s', sourceUrl: 'u'
  });
});

test('scrapers: parse saved HTML and JSON (checks the plumbing, not the live sites)', () => {
  const html = `<div class="style__product-box___liZTs">
      <div class="style__pro-title___3G3rz"> Glycomet 500 Tablet </div>
      <div class="style__price-tag___B2csA">₹52.5</div>
      <div class="style__pack-size___2JmUg">10 tablets</div></div>
    <div class="style__product-box___liZTs"><div class="style__pro-title___3G3rz"></div></div>`;
  const listings = parseOnemgListings(cheerio.load(html), 'https://x.test');
  assert.equal(listings.length, 1);
  assert.deepEqual(listings[0], { productName: 'Glycomet 500 Tablet', price: '₹52.5', packSize: '10 tablets', sourceUrl: 'https://x.test' });

  const apollo = extractApolloListings([{ products: [{ name: 'Dolo 650', price: 31 }] }, { data: [{ productName: 'Dolo 500', sellingPrice: 22 }] }, null], 'u');
  assert.deepEqual(apollo.map((l) => [l.productName, l.price]), [['Dolo 650', 31], ['Dolo 500', 22]]);
});

const price = (productName: string, sellingPrice: number): ScrapedPrice => ({ productName, sellingPrice, mrp: sellingPrice, sourceUrl: 'u' });
const metformin = { id: 1, medicineName: 'Metformin 500 Tablet', brandName: 'Glycomet 500' };

test('pickListing: right strength only, generic or brand name, cheapest of the matches', () => {
  const chosen = pickListing(
    [price('Metformin 1000mg Tablet', 10), price('Dolo 650', 5), price('Metformin 500mg Tablets 10s', 48), price('Glycomet 500 Tablet', 44), price('Metformin 5000', 1)],
    metformin
  );
  assert.equal(chosen?.productName, 'Glycomet 500 Tablet');
  assert.equal(pickListing([price('Dolo 650', 5)], metformin), null);
  assert.equal(pickListing([], metformin), null);
});

test('refresh: platforms fail independently; only a clean match is saved', async () => {
  const saved: unknown[] = [];
  const connector = (slug: string, search: Connector['search']): Connector => ({ slug, search });
  const outcomes = await refreshPricesWith(
    {
      timeoutMs: 50,
      save: (async (row: unknown) => void saved.push(row)) as never,
      enabled: async () => [
        { platformId: 1, connector: connector('ok', async () => [price('Metformin 500 Tablet', 40)]) },
        { platformId: 2, connector: connector('broken', async () => { throw new Error('boom'); }) },
        { platformId: 3, connector: connector('slow', () => new Promise(() => undefined)) },
        { platformId: 4, connector: connector('nomatch', async () => [price('Dolo 650', 9)]) }
      ]
    },
    metformin
  );

  const byPlatform = Object.fromEntries(outcomes.map((o) => [o.platform, o]));
  assert.equal(byPlatform.ok.status, 'updated');
  assert.equal(byPlatform.broken.status, 'error');
  assert.match(byPlatform.broken.message ?? '', /boom/);
  assert.equal(byPlatform.slow.status, 'error');
  assert.match(byPlatform.slow.message ?? '', /timed out/);
  assert.equal(byPlatform.nomatch.status, 'no_match');
  assert.equal(saved.length, 1);
});
