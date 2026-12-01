# Pharmacy fetching operations

Live fetching is **off** by default (`LIVE_FETCH_ENABLED=false`). The page selectors in the five connectors
have never been verified against the live sites.

## Before turning it on for a platform

1. Read the site's terms of use and `robots.txt`. Do not enable a site that forbids automated access.
2. Open its search page, inspect a product card, and update the selectors in
   `services/fetch-service/src/connectors/<platform>/`.
3. Save a sample page and add it to `tests/unit/fetch-service.test.ts`.
4. For `browser` platforms, install Chromium: `npx puppeteer browsers install chrome`.

## Built-in safety

- `robots.txt` is checked; if it cannot be read, the site is skipped.
- Requests to one site are at least `SCRAPER_MIN_DELAY_MS` apart.
- The bot identifies itself as `MedkartBot`; it does not disguise itself.
- Each platform fails on its own; stored prices keep being served.

## Day to day

Admin > Scrapers shows each source's last run, last success and last error, and can hide a source instantly.

| Status | Likely cause |
|---|---|
| `no_match` for everything | The site layout changed; update selectors |
| `error: disallowed by robots.txt` | The site does not permit it; leave it disabled |
| `error: timed out` | Slow site; check `FETCH_TIMEOUT_MS` |

## Adding a platform

Add it in Admin > Scrapers, write a connector (copy `onemg.scraper.ts`), register it in `connectors/registry.ts`,
then enable it.
