import type { CheerioAPI } from 'cheerio';

import { fetchAndParse } from '../../static-scrapers/cheerio-client';
import { toScrapedPrices } from '../mapper';
import type { Connector, RawListing } from '../types';

// Selectors are unverified placeholders; confirm against the live site before trusting results.
export function parseOnemgListings($: CheerioAPI, sourceUrl: string): RawListing[] {
  const listings: RawListing[] = [];
  $('.style__product-box___liZTs').each((_, el) => {
    const productName = $(el).find('.style__pro-title___3G3rz').text().trim();
    if (!productName) return;
    listings.push({
      productName,
      price: $(el).find('.style__price-tag___B2csA').text().trim() || null,
      packSize: $(el).find('.style__pack-size___2JmUg').text().trim() || null,
      sourceUrl
    });
  });
  return listings;
}

export const onemgConnector: Connector = {
  slug: '1mg',
  async search(medicineName) {
    const url = `https://www.1mg.com/search/all?name=${encodeURIComponent(medicineName)}`;
    return toScrapedPrices(parseOnemgListings(await fetchAndParse(url), url));
  }
};
