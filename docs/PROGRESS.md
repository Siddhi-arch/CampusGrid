# Project status

## Implemented
- Independent Git repository, npm lockfile, TypeScript, React, Tailwind and Express.
- Student registration, staff provisioning, role-aware dashboards and API checks.
- Resource creation, editing, archival, search, filtering, pagination and local-time availability.
- PostgreSQL exclusion, serialized writes, automated queue promotion, cancellation, audit and transactional outbox.
- WebSocket refresh, check-in passes, scanner and manual fallback, Redis integration and utilization reporting.
- Unit, integration, concurrency, browser and load tests. Docker Compose, Caddy and GitHub Actions configuration.

## Verified locally
See [test evidence](TESTING.md) for actual results. The updated local app was restarted on port 3000.

## Public source and hosted verification

[Public repository](https://github.com/Siddhi-arch/CampusGrid) · [GitHub Actions verification](https://github.com/Siddhi-arch/CampusGrid/actions/runs/52070899921) passed for 3981bf7, including Redis 7, PostgreSQL 17, Chromium, Docker build, Compose startup and an isolated backup restore. The application remains local.

## Open items
- The [browser demo](https://siddhi-arch.github.io/CampusGrid/) runs on GitHub Pages. Hosting of the shared service and external SMTP delivery are deferred.
- Email verification and recovery passed loopback SMTP tests. Configure a verified sender for real delivery. ZXing passed with a synthetic video feed. Physical webcam permission and optical scanning still need device testing. Campus SSO is outside this release.
- The UI books same-day intervals up to four hours. The API supports 24 hours. Resource capacity is informational. Booking history is capped at 500 results and the audit view shows 100 events.
- Establish campus-specific retention, backup schedules and monitoring policies before rollout. Live refresh events carry no personal data. Existing WebSocket sessions are rechecked every 15 seconds.
- Demand prediction is deferred because the workspace had no historical booking data.

See [release checklist](RELEASE.md) for the public preview, monitoring and backup tools and [portfolio kit](PORTFOLIO.md) for sharing materials.
