# API

Base path `/api/v1`. JSON in and out. Every route except register, login, refresh and logout needs
`Authorization: Bearer <access token>`.

Errors: `{ "error": { "code", "message", "requestId" }, "message", "issues"? }`.

## Accounts

| Method and path | Body | Result |
|---|---|---|
| POST `/auth/register` | `email, password, fullName?` | 201 `{ user, tokens }` |
| POST `/auth/login` | `email, password` | `{ user, tokens }` |
| POST `/auth/refresh` | `refreshToken` (single use) | new `{ user, tokens }` |
| POST `/auth/logout` | `refreshToken` | 204 |
| GET / PATCH `/auth/me` | `fullName?, phone?, notifyChannels?` | `{ user }` |
| POST `/auth/password` | `currentPassword, newPassword` | 204 |

## Medicines and safety

| Method and path | Notes |
|---|---|
| GET `/medicines?q=&form=&inStock=` | `{ items, suggestions }` |
| GET `/medicines/trending` | `{ items }` |
| GET `/medicines/:id` | medicine, prices (with anomaly flags), nppa, history, substitutes, interactions |
| GET `/medicines/:id/substitutes` | same salt, strength, form and release type; cheaper only |
| GET `/compare/:name` | fuzzy name lookup, unified comparison `{ source, match, data }` |
| WS `/compare/stream` | send `{type:"auth",token}`, then `{type:"compare",query}`; receive `ready, match, comparison, platform, done` |
| POST `/interactions/check` | `medicineIds?` or `names?` -> `{ interactions, checked, unresolved, disclaimer }` |
| POST `/condition/search` | `symptoms, age, durationDays?, pregnantOrBreastfeeding?` -> `emergency`, `see_doctor` or `self_care` |

## Prescriptions

| Method and path | Notes |
|---|---|
| POST `/prescriptions` | multipart field `image` (PNG, JPEG, WebP, 5 MB) -> 202 `{ id, status }` |
| GET `/prescriptions`, `/prescriptions/:id`, `/prescriptions/:id/status` | own only; status ends at `normalized` or `failed` |
| PATCH `/prescriptions/:id/items/:itemId` | `medicineId` confirms or corrects a line |

## Tracking

| Method and path | Body |
|---|---|
| GET / POST `/watchlist`, PATCH / DELETE `/watchlist/:id` | `medicineId, targetPrice` |
| GET `/alerts`, POST `/alerts/:id/read` | |
| GET / POST `/refills`, PATCH / DELETE `/refills/:id` | `medicineId, intervalDays, nextReminderOn` |
| POST `/track/click` | `medicineId, platformId` -> `{ url }` |

## Organisation and admin

| Method and path | Role |
|---|---|
| GET `/org/summary?orgId=&days=` | organisation admin, platform admin |
| GET `/admin/dashboard`, GET/POST `/admin/catalog` | platform admin |
| GET `/admin/users`, PATCH `/admin/users/:id` | platform admin |
| GET/POST `/admin/organisations` | platform admin |
| GET/POST `/admin/pharmacy-sources`, PATCH `/admin/pharmacy-sources/:slug`, POST `.../fetch` | platform admin |
| GET `/admin/anomalies`, PATCH `/admin/anomalies/:id`, POST `/admin/alerts/run` | platform admin |

Outside the base path: `/health`, `/ready`, `/metrics`.
