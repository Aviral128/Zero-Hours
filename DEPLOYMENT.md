# DEPLOYMENT.md — Local, Cloud Run & School LAN Deployment

## Local & School LAN Deployment (Docker Compose)
1. Copy `.env.example` to `.env` and set strong random values for `SQL_PASSWORD`, `SQL_ADMIN_PASSWORD`, and `ACCESS_CODE_KEY` (generate with `openssl rand -hex 32`).
   - Production startup enforces non-placeholder secrets and fails fast if `ACCESS_CODE_KEY` / `SQL_PASSWORD` are missing or set to placeholders.
2. Start PostgreSQL and the Node.js application (uses the multi-stage `Dockerfile`):
   ```bash
   docker compose up -d --build
   ```
3. Push the PostgreSQL schema (28+ tables across Official + isolated Mock Arena):
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
4. Access the competition portal at `http://<LAN-SERVER-IP>:3000/` and the Administrator Console at `http://<LAN-SERVER-IP>:3000/admin`.

## Server Sizing Recommendations (250–600 Concurrent Players / Batch)
- **CPU**: 4–8 vCPU (Node.js event loop + PostgreSQL connection pool `max: 45` connections)
- **RAM**: 8–16 GB (2–4 GB Node.js, 4–8 GB PostgreSQL shared buffers, headroom for 600+ SSE streams)
- **Network**: 1 Gbps school LAN uplink; static assets cached with 1-day headers and API responses marked `no-store`.
- **LAN Offline Guarantee**: Zero external AI calls required during gameplay (voice synthesis falls back automatically to browser speech synthesis / Web Audio comms when offline, and fonts fall back cleanly to system sans/monospace stacks).
- **Graceful Shutdown**: `SIGTERM`/`SIGINT` cleanly closes the HTTP listener, ends live SSE streams, and drains the PostgreSQL pool.

## Backup & Restore
```bash
# Backup
pg_dump -h "$SQL_HOST" -U "$SQL_ADMIN_USER" "$SQL_DB_NAME" > backup_$(date +%Y%m%d_%H%M%S).sql
# Restore
psql -h "$SQL_HOST" -U "$SQL_ADMIN_USER" "$SQL_DB_NAME" < backup_file.sql
```
