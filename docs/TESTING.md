# Testing and benchmark record

## Hosted verification

[GitHub Actions verification](https://github.com/Siddhi-arch/CampusGrid/actions/runs/52070899921) passed for revision 3981bf7 on Ubuntu. All verification steps succeeded, including npm ci, build, PostgreSQL 17 and Redis 7 integration tests, load test, Chromium, Docker image build, Compose health probe, pg_dump and isolated pg_restore. Deployment was intentionally skipped. Earlier local-only results below describe their individual environments.

## Placement release

All 14 local test entries passed. Coverage includes outbox rollback, delayed retry and concurrent delivery as well as the 32-request booking race. The standalone demo passed the student, faculty, administrator, mobile and tour checks. External SMTP and physical camera hardware remain separate checks.

## Earlier local run

Node 24 on Windows with embedded PostgreSQL, no live Redis. The build completed with the existing lucide-react warnings. npm test passed all 12 entries. npm run browser passed three account tabs, a virtual camera stream through ZXing, role checks, audit display, loopback SMTP verification and password recovery, including expired and reused links, old-password rejection and session revocation. The 12-screen standalone tour also passed a separate Edge check at 1440px and 390px. No physical webcam or external SMTP provider was exercised.

The new 200-request run took 1.502 seconds, yielding 10 confirmations, 190 conflicts and 133.19 requests/s including rejections. Median 58.64 ms, p95 605.96 ms and maximum 734.86 ms. Compare earlier runs below. Hardware load varies and these numbers are not a production SLO.

Run from CampusGrid with Node 24 after npm ci. Run suites sequentially because they share disposable storage.

| Command | Scope | Observed locally |
| --- | --- | --- |
| npm run build | Strict TypeScript then Vite | Passed. Two nonfatal lucide-react use-client warnings |
| npm test | Node test runner, Express HTTP and PostgreSQL | 10 passes including parent suite, 0 failures |
| npm run browser | Playwright and loopback SMTP | Passed on headless Edge with 3 captured messages |
| npm run load | Concurrent HTTP booking benchmark | Passed on two runs |
| npm audit --omit=dev | Registry vulnerability check at install time | 0 reported |

## Isolation
By default the Windows runner uses embedded PostgreSQL 19.0 under .local/suite on 55437. Development uses .local/dev on 55438. tests/support.ts accepts a TEST_DATABASE_URL environment variable only for database paths ending in _test. **These suites truncate application tables and reset identities. Always use a dedicated disposable database.** Browser tests require free loopback ports 3037 and 25256 and a current build. Windows uses Edge. Elsewhere install Playwright Chromium with npx playwright install --with-deps chromium.

## Assertions
- Interval parser rejects backwards ranges. HTTP rejects unauthenticated access, invalid input, role escalation and unauthorized cancellation.
- 32 concurrent HTTP requests for the same interval yield exactly one success and 31 conflicts. Direct SQL bypassing the application fails with 23P01, while the exact next interval succeeds.
- Queue ordering, duplicate prevention, and promotion are checked. Rotated QR tokens fail and two concurrent scans produce one success and one conflict.
- A temporary failing audit constraint deliberately emits 23514. The test expects HTTP 500 and checks that both reservation and audit inserts rolled back. A separate budget test expects 429.
- Browser automation registers a student, books, checks 390-pixel layouts for horizontal overflow, cancels, receives WebSocket frames and renders a QR PNG. The fixture updates the test user's role in SQL to inspect faculty and administrator views, creates and searches a resource, opens analytics and signs out. SMTP delivery uses a local capture server.

## Local measurements
Windows x64, Node 24.16.0, embedded PostgreSQL 19.0, memory limiter, no Redis. Eight authenticated sessions send ten successive bursts of 20 writes. Each burst contends for one new time interval on the same resource. Timing begins after signup and includes HTTP responses, both successes and expected conflicts. The pool grows on demand. Percentiles use ordered individual response times.

| Run | Seconds | Requests/s | p50 ms | p95 ms | Max ms | Confirmed | Conflicts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0.915 | 218.59 | 35.43 | 369.87 | 435.47 | 10 | 190 |
| 2 | 0.928 | 215.43 | 37.30 | 381.95 | 463.54 | 10 | 190 |

These short local runs establish correctness under contention. Successful reservation throughput, long-duration capacity and hosted latency require separate measurements. Redis integration, Docker, Linux CI, real camera scanning and external SMTP delivery were not exercised here.

## Staff and multi-account regression · 0d6f1a6

The updated npm test run reported 12 passes including the parent suite. Added supervisor checks, self-scan prevention, priority and approval collisions, weekly rollback, role controls, session revocation and explicit logout status. Headless Edge exercised three tabs in one cookie jar, reload, account switching, independent logout, People, supervisor assignment and a real student-to-faculty approval flow. The latest 200-request run returned 10 confirmations and 190 expected conflicts, 125.44 requests/s, p50 60.68 ms, p95 699.24 ms. This short local run was slower than the original two.
