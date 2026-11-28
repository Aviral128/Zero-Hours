# DEPLOYMENT.md — Local, Cloud Run & School LAN Deployment

## Local & School LAN Deployment (Docker Compose)
1. Copy `.env.example` to `.env` and populate PostgreSQL credentials and `SESSION_SECRET`.
2. Start PostgreSQL and the Node.js application:
   ```bash
   docker compose up -d --build
   ```
3. Push database schema and initialize competition challenges:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
4. Access the competition portal at `http://<LAN-SERVER-IP>:3000/` and the Administrator Console at `http://<LAN-SERVER-IP>:3000/admin`.

## Server Sizing Recommendations (250 Concurrent Players / Batch)
- **CPU**: 4 vCPU (Node.js event loop + PostgreSQL connection pool)
- **RAM**: 8 GB minimum (2 GB Node.js, 4 GB PostgreSQL shared buffers, 2 GB OS/headroom)
- **Network**: 1 Gbps school LAN uplink; static assets cached with immutable headers.
- **LAN Offline Guarantee**: Zero external AI API calls during competition. Fonts fall back cleanly to system geometric sans/monospace stacks if internet is disconnected.

## Backup & Restore
```bash
# Backup
pg_dump -h "$SQL_HOST" -U "$SQL_ADMIN_USER" "$SQL_DB_NAME" > backup_$(date +%Y%m%d_%H%M%S).sql
# Restore
psql -h "$SQL_HOST" -U "$SQL_ADMIN_USER" "$SQL_DB_NAME" < backup_file.sql
```
