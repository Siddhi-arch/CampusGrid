# Development log

## 01 · Workspace and persistence
The parent contained only .git. Created CampusGrid, initialized an independent main branch and ran npm init. The first registry request failed DNS resolution in the sandbox. Retried with network access. Node v24.16.0 and Git were present. Docker, psql and redis-server were absent from PATH.

Added ignore files, AGENTS.md, strict tsconfig.json and vite.config.ts with Tailwind and HTTP/WebSocket proxies. server/schema.sql introduces accounts, hashed sessions, resources, bookings, audit and a transactional mail outbox. server/seed.sql provides nine example resources separately from schema installation. The GiST constraint maps each integer resource to a singleton range to avoid an extension dependency. Half-open intervals permit adjacent reservations. The partial unique index also rejects duplicate queue entries.
