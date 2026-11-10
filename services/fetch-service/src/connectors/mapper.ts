import type { RawListing, ScrapedPrice } from './types';

export function parsePrice(value: string | number | null): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  if (!value) return null;
  const match = value.replace(/,/g, '').match(/\d+(\.\d+)?/);
  const parsed = match ? Number(match[0]) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

// Search pages rarely show MRP, so it falls back to the selling price (0% discount) until a connector can read it.
export function toScrapedPrice(raw: RawListing): ScrapedPrice | null {
  const sellingPrice = parsePrice(raw.price);
  if (!raw.productName || sellingPrice === null) return null;
  return {
    productName: raw.productName,
    sellingPrice,
    mrp: sellingPrice,
    packSize: raw.packSize ?? undefined,
    sourceUrl: raw.sourceUrl
  };
}

export function toScrapedPrices(listings: RawListing[]): ScrapedPrice[] {
  return listings.map(toScrapedPrice).filter((price): price is ScrapedPrice => price !== null);
}
