# Research: sessions and CSRF tokens when fetching pharmacy sites

**Status:** open. Not implemented. `services/fetch-service/src/sessions/` holds only the interface.

Connectors currently request public search pages anonymously.

## Questions to answer per platform

1. Do the terms of use permit automated access at all? Is there an official or partner API? Prefer that.
2. Are prices visible without a session, or only after a location or pincode is set?
3. If a session is required, is obtaining it automatically permitted? Do not work around access controls,
   captchas or bot protection.
4. Where would session data be stored, for how long, and who can read it?

## Likely outcomes

- Public pages are enough: keep anonymous access.
- A pincode cookie is needed and permitted: a small per-platform session pool with expiry.
- Access is refused or needs circumvention: drop the platform or seek a partnership.
