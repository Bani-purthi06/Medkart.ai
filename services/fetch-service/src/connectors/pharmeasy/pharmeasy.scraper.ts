import type { CheerioAPI } from 'cheerio';

import { fetchAndParse } from '../../static-scrapers/cheerio-client';
import { toScrapedPrices } from '../mapper';
import type { Connector, RawListing } from '../types';

// Selectors are unverified placeholders; confirm against the live site before trusting results.
export function parsePharmeasyListings($: CheerioAPI, sourceUrl: string): RawListing[] {
  const listings: RawListing[] = [];
  $('.ProductCard_medicineUnitContainer__i5F4k').each((_, el) => {
    const productName = $(el).find('.ProductCard_medicineName__6-mtNZ').text().trim();
    if (!productName) return;
    listings.push({
      productName,
      price: $(el).find('.ProductCard_ourPrice__RtCazM').text().trim() || null,
      packSize: $(el).find('.ProductCard_packSize__2GaJ0').text().trim() || null,
      sourceUrl
    });
  });
  return listings;
}

export const pharmeasyConnector: Connector = {
  slug: 'pharmeasy',
  async search(medicineName) {
    const url = `https://pharmeasy.in/search/all?name=${encodeURIComponent(medicineName)}`;
    return toScrapedPrices(parsePharmeasyListings(await fetchAndParse(url), url));
  }
};
