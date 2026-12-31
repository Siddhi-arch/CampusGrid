# Development log

## 01 · Workspace and persistence
The parent contained only .git. Created CampusGrid, initialized an independent main branch and ran npm init. The first registry request failed DNS resolution in the sandbox. Retried with network access. Node v24.16.0 and Git were present. Docker, psql and redis-server were absent from PATH.

Added ignore files, AGENTS.md, strict tsconfig.json and vite.config.ts with Tailwind and HTTP/WebSocket proxies. server/schema.sql introduces accounts, hashed sessions, resources, bookings, audit and a transactional mail outbox. server/seed.sql provides nine example resources separately from schema installation. The GiST constraint maps each integer resource to a singleton range to avoid an extension dependency. Half-open intervals permit adjacent reservations. The partial unique index also rejects duplicate queue entries.

## 02 · Engine and services
132328a records the initial schema. Commit 67f3bec adds npm manifests, server/db.ts (pool, transaction, scrypt, digest and audit), booking.ts (lock, overlaps, reserve, cancel, issue, checkin) and scripts/embedded.ts. First installed the Windows PostgreSQL package, executed schema and seed, and observed PostgreSQL 19.0. The helper failed to terminate under sandbox process isolation. Replaced its Windows start/stop with pg_ctl and suppressed inherited pipes. Ran the suite with Windows process permissions.

## 03 · API and first verification
Extracted validation.ts so tests exercise the same interval parser as HTTP. app.ts mounts session and access checks, catalog, booking, staff and reporting routes. services.ts adds Redis, in-process development counters, expiry and SMTP delivery. main.ts attaches WebSockets to committed pg_notify events. account.ts provisions staff separately. scripts/local.ts starts a persistent development cluster.

Added tests/support.ts to start a separate database, tests/engine.test.ts and tests/load.ts. After correcting the Windows runner, npm test reported 8 passed, 0 failed including suite container. Verified 1 acceptance and 31 conflicts, direct SQLSTATE 23P01, adjacency, promotion, session checks, replay rejection and outbox counts. Added the Vite HTML entry.

## 04 · Client and browser verification
8023448 finished the HTTP layer. First local load run with 8 sessions, 10 rounds of 20 requests and no Redis returned exactly 10 confirmations and 190 conflicts in 0.915 seconds (218.59 requests/s, p50 35.43 ms, p95 369.87 ms, max 435.47 ms). Includes initial database pool growth. This is local evidence only.

Created src/main.tsx with Login, Campus artwork, Dashboard, Modal, Calendar, Editor and Scanner. React renders role-aware navigation. The date strip queries PostgreSQL through /availability. WebSocket events trigger fresh reads. QR creation and camera decoding are loaded on demand. src/styles.css imports Tailwind and adds the responsive sidebar, card layouts, modal and mobile navigation.

TypeScript and Vite built successfully with lucide-react directive warnings. Added shutdown to server/main.ts and cleanup to scripts/local.ts. tests/browser.ts uses headless Edge against the built site and actual WebSocket server. It passed student signup, live connection, booking, mobile width checks at 390px, cancellation and logout. A loopback smtp-server captured two mails from tick. npm audit --omit=dev reported zero known vulnerabilities at the time.

## 05 · Packaging and regression checks
f8efef2 captures the initial client and browser flow. Docker and WSL were unavailable. Added a multistage Dockerfile, compose.yaml for PostgreSQL, Redis, app and optional Caddy gateway, .env.example and .github/workflows/ci.yml. Moved tsx into runtime dependencies for the production image. The manual production job sends a Git archive to an operator-configured cloud host. No remote or cloud secrets were supplied.

Separated the client into main.tsx, Dashboard.tsx, dialogs.tsx and api.ts. Formatting and type checking exposed a missing Box fallback import, which was corrected before rebuilding. setup now seeds only an empty resource catalog. Isolated browser mail and test configuration, expanded the browser script to cover all three views and actual WebSocket frames, and added fault injection and rate-limit tests. The rebuilt Edge run passed and captured three local messages. The latest npm test run reported 10 passed including the suite container. SQLSTATE 23514 is deliberately triggered to prove outbox failure rolls back both audit and reservation.

A second load run returned 215.43 requests/s and p95 381.95 ms with the same 10/190 outcome. Checked the development bootstrap directly on port 3000. Both / and /api/health returned HTTP 200 and the signal handler shut down the cluster. Created README and architecture and schema guides. Live Redis, container startup, hosted automation and external email remain unverified.

## 06 · Handoff
19fb1be records the deployment assets, revised components, regression tests and initial runbooks. Completed API_DOCUMENTATION.md, TESTING.md, DEPLOYMENT.md and PROGRESS.md. Checked relative Markdown links with Node. The local Python environment lacked PyYAML, so Prettier parsed and checked both YAML files. This validates syntax only. Verified that no node_modules, .local data or .env secrets are tracked and that the parent contains only its original .git and CampusGrid.

To replay the sequence use git log --reverse --oneline, then git show --stat with each short hash above. Study server/schema.sql alongside reserve and cancel in server/booking.ts, then read the corresponding assertions in tests/engine.test.ts. The development database is separate from every test run.

## 07 · Local dashboard demonstration
Following 8cd8921, provisioned three demo accounts and verified their logins. Added scripts/demo.ts to populate only the running development database. The loader requires the three demo accounts and the nine original resources. It locks resources, preserves existing reservations, creates twelve fictional participants, and inserts simulated events tagged campus-demo-v1 without sending mail. One transaction commits all changes and triggers the live refresh. The advisory lock and audit marker prevent duplicate loads.

On 27 December 2026, verified 237 historical, 3 ongoing and 37 upcoming confirmed reservations, 7 waiting, 10 expired and 19 cancelled rows. There were 202 simulated check-ins and 544 synthetic audit entries. Both pre-existing reservations remained intact. The overlap query returned zero conflicts and a second invocation skipped the load. Historical times and utilization are illustrative. Development services are running again.

## 08 · Role management, supervised resources and simultaneous dashboards

After 69f90bb, extended server/schema.sql in place and added server/management.ts for access requests, role changes, account status and supervisor assignments. API authorization checks run server-side. Changed roles invalidate sessions. Removed supervisor assignments when faculty lose access. Public registration remains student-only.

Extended reserve, decide, checkin and cancel in server/booking.ts and validation.ts. Weekly generation uses PostgreSQL calendar arithmetic and one transaction to avoid partial schedules. Assigned supervisors and admins can block open exam or event slots and review pending requests. Self-check-in is denied. services.ts expires pending requests.

In app.ts and main.ts, paired named HttpOnly cookies with non-secret tab selectors for HTTP and WebSockets. src/Accounts.tsx and api.ts handle account selection. Dashboard.tsx, Management.tsx, main.tsx and dialogs.tsx expose role review, assignments, booking types and profile switching. Resource policy fields are read live so Redis catalog caching cannot delay supervision changes.

An early logout response failed after deleting the session because its request parameter was misnamed. Corrected it and asserted HTTP 200. Commit 0d6f1a6 includes the feature code and expanded tests. Build passed with the existing icon warnings. All 12 test entries passed. Edge verified three simultaneous roles in one context, switching, reloads, independent logout, assignment and approval. A fresh 200-request load test confirmed exactly ten slots with 190 expected conflicts.

Applied the migration to the local development database. Preserved all 315 bookings and 16 users. Assigned demo faculty to Robotics Lab, Networks Lab, Cinema Camera and Orion Hall. Restricted Networks Lab. Restarted the app and verified HTTP 200 on the homepage, /api/accounts and /api/health at both local hostnames.

## 09 · Readable audit activity
Updated the admin-only audit query in server/app.ts to resolve actors, booking owners, supervisors, access targets and resource names for the latest 100 events. Older check-ins store the booking under id. Demo check-ins use booking. Both formats now resolve without rewriting historical data. Status reflects the original event, while joined names reflect current records.

Replaced the JSON rendering in Dashboard.tsx with AuditLog.tsx and audit.css. Added local timestamps, text badges, responsive layouts and search. Build and all 12 test entries passed. tests/browser.ts verified actor, booking ID, event time, earlier pending status, search and mobile width in Edge. Restarted the local app and verified the three screenshot entries through a temporary admin session. Booking 316 resolved to Cinema Camera and no booking names were missing in the latest 100 events.

## 10 · Release preparation

Starting at aea0b03, added server/access.ts, src/Recovery.tsx and access_links. Production registration requires verification. Links carry a 20-minute secret in a URL fragment. The database stores its digest. Password reset invalidates sessions, outstanding QR passes and access links. Added WebSocket session expiry checks, GET /api/operations and ops/check.mjs.

Updated the PostgreSQL fixtures and extended tests/browser.ts with local SMTP capture and a virtual camera. Fixed a transport typing error and a browser evaluation problem caused by a TypeScript helper. The final build passed, npm test reported 12 passes, and Edge decoded an actual QR via the synthetic stream. Verification, expiry, reset, replay rejection and session revocation passed. The latest 200-response load run recorded 10 confirmations, 190 conflicts and 133.19 requests/s. The production dependency audit reported zero known vulnerabilities.

Created scripts/portfolio.mjs and used Playwright against synthetic data. Confirmed the sample pass was consumed and replay failed. Captured 12 screens and encoded a silent 72-second MP4 with FFmpeg. Verified all 12 steps of the static tour in Edge at 1440px and 390px. Added README diagrams, release checklist, portfolio drafts, ISC license matching package metadata and a manual Pages workflow.

Added backup and restore-check scripts for the Compose host. Created a Windows profile-encrypted snapshot locally and verified all 1,032 archive entries. Restarted the development service and checked the health probe and recovery UI. Reviewed staged files and Git history for common credential patterns. Matches were Compose interpolation and local SMTP test fixtures. No local database or backup files were staged. The approved GitHub repository is public. App hosting, Pages activation and real email remain deferred by request.

## 11 · Public source and hosted CI

Published the full main history to the authorized public Siddhi-arch/CampusGrid repository. Checked that the public tree excludes local data, secrets and dependencies. Commit 3981bf7 passed [GitHub Actions verification](https://github.com/Siddhi-arch/CampusGrid/actions/runs/52070899921) including the Redis-backed HTTP and load tests, Ubuntu Chromium, Docker build and Compose smoke test with PostgreSQL backup and scratch database restore. Confirmed that the production job did not run. Public app hosting, SMTP delivery and Pages activation remain deferred by request.

## 12 · GitHub Pages

After abb2f38, enabled Pages with the Actions build type and published the guided tour. For the requested free browser-only deployment, added a separate Vite demo mode. src/DemoHome.tsx selects synthetic profiles and src/demo.ts simulates bookings, review, waiting-list promotion, attendance and audit history. The UI shares data across tabs via browser storage and uses Web Locks where available. No shared authentication, SMTP, Redis or database is connected to this build.

Updated the Pages workflow to publish demo-dist with the tour under /tour/. The standard application build retains the Express API. tests/demo.mjs passed locally under the repository URL prefix with three profiles, approval, audit history, a QR pass, a narrow viewport and zero API requests.

## Simplified local build · December 2026

The resource list and occupancy now use one PostgreSQL query. Removed the distributed cache, operations endpoint, booking notification queue and cloud gateway. Booking and audit still commit together. Account email remains available. Existing mail tables are left untouched and queued booking emails no longer send.

Node 24 build and all 12 test entries passed with embedded PostgreSQL. The concurrency test accepted one of 32 simultaneous requests. The Edge check initially timed out on the virtual camera. Centering the fixture and bringing the faculty tab forward let the full browser suite pass. The standalone demo also passed. Physical cameras and external SMTP were outside this run. Compose configuration validated locally. Container startup and remote deployment were not tested.

## Booking reliability

The booking, audit entry and notification now commit together. A background task sends queued mail after commit. The optional HTTPS Compose override adds Caddy. The legacy mail table stays untouched.

Node 24 build and 14 test entries passed. One of 32 competing requests succeeded. Tests forced an outbox failure, simulated an SMTP failure, advanced the retry time and raced two senders. Edge verified booking mail through local SMTP, account recovery, role checks and QR scanning from synthetic video. Both Compose files validated together. Docker was offline. Public hosting and external delivery remain unverified.

## Placement portfolio release

Rebuilt the application and browser demo. All 14 local test entries passed. The release illustrates the PostgreSQL concurrency test and transactional notification handling.
