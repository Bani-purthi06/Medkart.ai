// Where a shopper lands on the pharmacy's own website. Ordering and payment happen there, not in this app.
// Each address was opened in a browser and checked on 1 December 2026; pharmacies can change them at any time.
const SEARCH_PAGES: Record<string, (query: string) => string> = {
  '1mg': (q) => `https://www.1mg.com/search/all?name=${q}`,
  pharmeasy: (q) => `https://pharmeasy.in/search/all?name=${q}`,
  netmeds: (q) => `https://www.netmeds.com/products?q=${q}`,
  truemeds: (q) => `https://www.truemeds.in/search/${q}`,
  apollo247: (q) => `https://www.apollopharmacy.in/search-medicines/${q}`
};

// A stored link counts as a real page only if it points further than the pharmacy's home page.
function isDeepLink(url: string): boolean {
  try {
    const { protocol, pathname, search } = new URL(url);
    return /^https?:$/.test(protocol) && (pathname !== '/' || search !== '');
  } catch {
    return false;
  }
}

// Brand names find the exact product. Made-up sample brands would find nothing, so those use the generic name.
function searchTerm(medicine: { medicineName: string; brandName: string }): string {
  const generic = /^generic /i.test(medicine.medicineName) || /^samplegen /i.test(medicine.brandName);
  return generic ? medicine.medicineName.replace(/^generic /i, '') : medicine.brandName;
}

// The stored product page if there is one, otherwise the pharmacy's search results for this medicine.
export function pharmacyLink(
  platformSlug: string,
  medicine: { medicineName: string; brandName: string },
  storedUrl?: string | null
): string | null {
  if (storedUrl && isDeepLink(storedUrl)) return storedUrl;
  const page = SEARCH_PAGES[platformSlug];
  return page ? page(encodeURIComponent(searchTerm(medicine))) : (storedUrl ?? null);
}
