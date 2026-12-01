# Deployment

The app ships as two containers (website with nginx, API) plus PostgreSQL and Redis.

## Single server with Docker Compose

1. On a Linux server with Docker, clone the repository.
2. Create `.env` next to `docker-compose.yml`:

   ```
   JWT_SECRET=<at least 32 random characters>
   POSTGRES_PASSWORD=<a strong password>
   PUBLIC_URL=https://your-domain.example
   METRICS_TOKEN=<random value>
   OPENAI_API_KEY=
   ```

   Generate a secret: `openssl rand -hex 48`. The API refuses to start in production without a strong one.
3. Start everything: `docker compose --profile app up -d --build`
4. Create the first admin:

   ```bash
   docker compose run --rm api node --import tsx scripts/db/create-admin.ts you@example.com 'AStrongPassword123'
   ```

5. The site listens on port 8080. Put HTTPS in front of it (Caddy, a cloud load balancer, or nginx with Let's Encrypt)
   and set `TRUST_PROXY=2` for the API when there are two proxies.

## Before real users

- [ ] HTTPS only; port 8080 closed to the internet once the HTTPS proxy is in place
- [ ] Strong `JWT_SECRET` and `POSTGRES_PASSWORD`; `.env` never committed
- [ ] Daily database backups, and a restore that has been tried:
  `docker compose exec postgres pg_dump -U medcompare medcompare > backup.sql`
- [ ] Sample data replaced: NPPA ceilings, interaction list (pharmacist-verified), generics, OTC list
- [ ] Symptom red-flag rules reviewed by a clinician
- [ ] Privacy policy and consent for prescription images and symptom text (especially if OpenAI is enabled)
- [ ] Legal review of showing prices and linking to pharmacies, and of each site's terms before live fetching
- [ ] Monitoring on `/ready` and `/metrics`

## Updating

```bash
git pull
docker compose --profile app up -d --build
```

The `migrate` service applies new database changes before the API starts.

## Limits of this setup

- One API instance only: rate limits, the prescription queue and metrics live in memory. Running several
  instances needs a shared rate-limit store and a job queue.
- Truemeds and Apollo connectors need Chromium, which the API image does not include.
- The `Publish images` GitHub workflow pushes images to GitHub's registry; it does not deploy them to a server.
