# Roles and permissions

| Action | Anonymous | Customer | Organisation admin | Platform admin |
|---|---|---|---|---|
| Register, log in | Yes | Yes | Yes | Yes |
| Search, compare, substitutes, interaction and symptom checks | No | Yes | Yes | Yes |
| Upload and read own prescriptions | No | Own only | Own only | Own only |
| Watchlist, alerts, refills | No | Own only | Own only | Own only |
| Organisation report (totals only) | No | No | Own organisation | Any organisation |
| Catalogue, pharmacy sources, anomaly review | No | No | No | Yes |
| Manage users, roles, organisations | No | No | No | Yes |

Rules enforced by the server:

- Admin and organisation routes re-read the account from the database, so demotion or deactivation applies at once.
- An organisation admin's `?orgId=` is ignored; they are pinned to their own organisation.
- Organisation reports need at least 5 members and never include names, individuals or medicines.
- Another user's data answers `404`, as if it did not exist.
- Registration always creates a customer. The first platform admin is created with `npm run create-admin`.
- An admin cannot deactivate or demote their own account.

Tests: `tests/security/`. Single sign-on (OIDC/SAML) is not implemented.
