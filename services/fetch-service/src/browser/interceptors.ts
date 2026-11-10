import type { HTTPResponse, Page } from 'puppeteer';

export interface InterceptedResponse {
  url: string;
  json: unknown;
}

// Collects JSON from XHR/fetch calls whose URL matches, as an alternative to reading the rendered DOM.
export function captureJsonResponses(page: Page, urlPattern: RegExp): { results: InterceptedResponse[]; stop: () => void } {
  const results: InterceptedResponse[] = [];

  const listener = async (response: HTTPResponse) => {
    const url = response.url();
    const type = response.request().resourceType();
    if (urlPattern.test(url) && (type === 'xhr' || type === 'fetch')) {
      try {
        results.push({ url, json: await response.json() });
      } catch {
        // not JSON, or the body was already discarded; skip it
      }
    }
  };

  page.on('response', listener);
  return { results, stop: () => page.off('response', listener) };
}
