import type { CheerioAPI } from 'cheerio';

import { fetchAndParse } from '../../static-scrapers/cheerio-client';
import { toScrapedPrices } from '../mapper';
import type { Connector, RawListing } from '../types';

// Selectors are unverified placeholders; confirm against the live site before trusting results.
export function parseNetmedsListings($: CheerioAPI, sourceUrl: string): RawListing[] {
  const listings: RawListing[] = [];
  $('.product-item-info').each((_, el) => {
    const productName = $(el).find('.product-item-name').text().trim();
    if (!productName) return;
    listings.push({
      productName,
      price: $(el).find('.price').first().text().trim() || null,
      packSize: $(el).find('.pack-size').text().trim() || null,
      sourceUrl
    });
  });
  return listings;
}

export const netmedsConnector: Connector = {
  slug: 'netmeds',
  async search(medicineName) {
    const url = `https://www.netmeds.com/catalogsearch/result?q=${encodeURIComponent(medicineName)}`;
    return toScrapedPrices(parseNetmedsListings(await fetchAndParse(url), url));
  }
};
