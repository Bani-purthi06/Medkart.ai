# Incident response

Every error response carries a `requestId`, also sent as the `x-request-id` header. Search the API logs for it.

| Situation | First action |
|---|---|
| Site down | `curl <host>/ready` shows whether the database or Redis is down; `docker compose logs api` |
| Redis down | Comparisons still work; login refresh does not. Restart Redis |
| Wrong prices shown | Disable the source in Admin > Scrapers (takes effect immediately) |
| Wrong interaction or substitute shown | Treat as a safety incident: fix the data in `data/seeds/`, run `db:setup`, restart |
| A symptom that should escalate did not | Safety incident: add the phrase to `red-flags.json` and to the eval cases, deploy |
| Leaked `JWT_SECRET` | Change it and restart; everyone must log in again |
| Leaked OpenAI key | Delete it in the OpenAI dashboard and create a new one |
| Compromised account | Admin > Users > Deactivate (blocks login and refresh; admin routes at once) |

A deactivated customer's current access token keeps working on customer routes until it expires (15 minutes).
