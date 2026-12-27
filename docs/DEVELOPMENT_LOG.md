# Development log

## 01 · Workspace and persistence
The parent contained only .git. Created CampusGrid, initialized an independent main branch and ran npm init. The first registry request failed DNS resolution in the sandbox. Retried with network access. Node v24.16.0 and Git were present. Docker, psql and redis-server were absent from PATH.

Added ignore files, AGENTS.md, strict tsconfig.json and vite.config.ts with Tailwind and HTTP/WebSocket proxies. server/schema.sql introduces accounts, hashed sessions, resources, bookings, audit and a transactional mail outbox. server/seed.sql provides nine example resources separately from schema installation. The GiST constraint maps each integer resource to a singleton range to avoid an extension dependency. Half-open intervals permit adjacent reservations. The partial unique index also rejects duplicate queue entries.

## 02 · Engine and services
132328a records the initial schema. Commit 67f3bec adds npm manifests, server/db.ts (pool, transaction, scrypt, digest and audit), booking.ts (lock, overlaps, reserve, cancel, issue, checkin) and scripts/embedded.ts. First installed the Windows PostgreSQL package, executed schema and seed, and observed PostgreSQL 19.0. The helper failed to terminate under sandbox process isolation. Replaced its Windows start/stop with pg_ctl and suppressed inherited pipes. Ran the suite with Windows process permissions.

## 03 · API and first verification
Extracted validation.ts so tests exercise the same interval parser as HTTP. app.ts mounts session and access checks, catalog, booking, staff and reporting routes. services.ts adds Redis, in-process development counters, expiry and SMTP delivery. main.ts attaches WebSockets to committed pg_notify events. account.ts provisions staff separately. scripts/local.ts starts a persistent development cluster.

Added tests/support.ts to start a separate database, tests/engine.test.ts and tests/load.ts. After correcting the Windows runner, npm test reported 8 passed, 0 failed including suite container. Verified 1 acceptance and 31 conflicts, direct SQLSTATE 23P01, adjacency, promotion, session checks, replay rejection and outbox counts. Added the Vite HTML entry.
