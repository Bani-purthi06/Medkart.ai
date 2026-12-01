# Run Medkart.ai on your computer (Windows)

## What you need once

- Node.js 22 or newer
- PostgreSQL (running) and Redis (running), or Docker Desktop
- Google Chrome (only for the browser test)

## First-time setup

Open PowerShell in the project folder.

```powershell
corepack pnpm install
Copy-Item .env.example .env      # skip if .env already exists
```

If you have no database yet, either run `docker compose up -d`, or create it in your own PostgreSQL:

```sql
CREATE USER medcompare WITH PASSWORD 'medcompare';
CREATE DATABASE medcompare OWNER medcompare;
```

Then create the tables and load the data (safe to run again, and needed after every `git pull`):

```powershell
npm run db:setup
```

Optional, for demos only: give every medicine an **invented** price and delivery time at each pharmacy, so the
comparison screen is filled in. Never use this on a database real users see.

```powershell
npm run db:demo-prices
```

Create your own admin account:

```powershell
npm run create-admin -- you@example.com "ChooseAPassword123"
```

## Every day

Window 1 (backend, http://localhost:4100):

```powershell
npm run dev:gateway
```

Window 2 (website, http://localhost:5173):

```powershell
npm run dev:web
```

Open http://localhost:5173 and create an account, or log in with the admin account.

## Checks

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the backend code |
| `npm test` | All backend tests (needs database and Redis) |
| `npm run test:e2e` | Clicks through every screen in Chrome (both servers must be running) |
| `npm run eval:anomaly` | Price-anomaly accuracy report |

## Common problems

| Message | Fix |
|---|---|
| `password authentication failed` | Check `DATABASE_URL` in `.env` |
| `column ... does not exist` or `relation ... does not exist` | Run `npm run db:setup` |
| "Cannot reach the server" on the website | Window 1 is not running |
| `EADDRINUSE` | Another copy is already using that port; close it |
| `Too many requests` | Wait 15 minutes, or restart the backend |

The old `backend/` folder is no longer used.
