import { captureJsonResponses } from '../../browser/interceptors';
import { openRenderedPage } from '../../browser/puppeteer';
import { toScrapedPrices } from '../mapper';
import type { Connector, RawListing } from '../types';

interface ApolloItem {
  name?: string;
  productName?: string;
  price?: number;
  sellingPrice?: number;
  packSize?: string;
}

// The JSON field names are unverified placeholders; confirm in DevTools > Network > XHR.
export function extractApolloListings(responses: unknown[], sourceUrl: string): RawListing[] {
  const listings: RawListing[] = [];
  for (const json of responses) {
    const body = json as { products?: ApolloItem[]; data?: ApolloItem[] } | null;
    for (const item of body?.products ?? body?.data ?? []) {
      listings.push({
        productName: item.name ?? item.productName ?? '',
        price: item.price ?? item.sellingPrice ?? null,
        packSize: item.packSize ?? null,
        sourceUrl
      });
    }
  }
  return listings;
}

// Browser mode: captures the site's own JSON search call instead of reading the page markup.
export const apollo247Connector: Connector = {
  slug: 'apollo247',
  async search(medicineName) {
    const url = `https://www.apollo247.com/search-medicines?q=${encodeURIComponent(medicineName)}`;
    let capture: ReturnType<typeof captureJsonResponses> | undefined;
    const page = await openRenderedPage(url, {
      timeoutMs: 20000,
      beforeNavigate: (p) => {
        capture = captureJsonResponses(p, /\/api\/.*search.*products/i);
      }
    });
    try {
      return toScrapedPrices(extractApolloListings((capture?.results ?? []).map((r) => r.json), url));
    } finally {
      capture?.stop();
      await page.close();
    }
  }
};
