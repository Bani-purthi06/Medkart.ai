// What a scraper pulls off a page, before any cleaning.
export interface RawListing {
  productName: string;
  price: string | number | null;
  packSize: string | null;
  sourceUrl: string;
}

// Cleaned, platform-independent price row. Every connector produces this.
export interface ScrapedPrice {
  productName: string;
  sellingPrice: number;
  mrp: number;
  packSize?: string;
  deliveryEta?: string;
  sourceUrl: string;
}

export interface Connector {
  // Matches platforms.platform_slug in the database.
  slug: string;
  search(medicineName: string): Promise<ScrapedPrice[]>;
}
