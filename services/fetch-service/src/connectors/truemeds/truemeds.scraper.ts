import { openRenderedPage } from '../../browser/puppeteer';
import { toScrapedPrices } from '../mapper';
import type { Connector, RawListing } from '../types';

// Browser mode: reads the rendered page. Selectors are unverified placeholders.
export const truemedsConnector: Connector = {
  slug: 'truemeds',
  async search(medicineName) {
    const url = `https://www.truemeds.in/search?q=${encodeURIComponent(medicineName)}`;
    const page = await openRenderedPage(url);
    try {
      await page.waitForSelector('.product-card', { timeout: 8000 }).catch(() => null);
      const cards = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.product-card')).map((card) => ({
          productName: card.querySelector('.product-name')?.textContent?.trim() ?? '',
          price: card.querySelector('.product-price')?.textContent?.trim() ?? null,
          packSize: card.querySelector('.pack-size')?.textContent?.trim() ?? null
        }))
      );
      const listings: RawListing[] = cards.map((card) => ({ ...card, sourceUrl: url }));
      return toScrapedPrices(listings);
    } finally {
      await page.close();
    }
  }
};
