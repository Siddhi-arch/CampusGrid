# CampusGrid

[How a booking survives an email outage](docs/INTERVIEW.md) · [Interview and résumé notes](docs/PORTFOLIO.md)

**One room, 32 simultaneous requests.** A PostgreSQL-backed test accepted one booking and rejected 31 conflicts. The reservation, audit entry and email notification commit together. A background sender retries failed deliveries. [See the concurrency and rollback tests](tests/engine.test.ts).

**[Launch the interactive demo](https://siddhi-arch.github.io/CampusGrid/)** · [Take the guided tour](https://siddhi-arch.github.io/CampusGrid/tour/)

Select Student, Faculty or Administrator without a password. Open each role in a separate tab in the same browser profile to try a Networks Lab request and approval. This public build uses synthetic records stored in your browser. Reset demo restores the examples. Real accounts, shared PostgreSQL transactions and account recovery run only in the full application.

[![Build and integration tests](https://github.com/Siddhi-arch/CampusGrid/actions/workflows/ci.yml/badge.svg)](https://github.com/Siddhi-arch/CampusGrid/actions/workflows/ci.yml) ![Node 24](https://img.shields.io/badge/Node.js-24-317947) ![React](https://img.shields.io/badge/React-19-145077) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-1d58a0) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-GiST-30577e) ![License](https://img.shields.io/badge/license-ISC-216653)

CampusGrid helps students book shared labs, rooms and equipment. Faculty can approve requests and verify attendance, and administrators can track who reserved a resource and who actually checked in.

**[72-second product walkthrough](docs/media/CampusGrid.mp4)** · [Test evidence](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md) · [Design decisions](docs/ARCHITECTURE.md)

![Student resource finder with live occupancy and category filters](docs/media/explore.png)

## Follow one booking

Start with POST /bookings in [app.ts](server/app.ts). Follow reserve, lock and overlaps in [booking.ts](server/booking.ts). Predict the result for 9–11 followed by 11–12, then check prevent_overlap in [schema.sql](server/schema.sql).

## What happens when 32 people request one slot?

In the local concurrency test, one request succeeded and 31 received HTTP 409. The test sends 32 parallel requests from one session. A separate workload rotates eight accounts. The database also rejects conflicting writes sent directly through SQL.

1. The API locks the requested resource in PostgreSQL. Different resources can proceed independently.
2. A partial GiST exclusion constraint prevents overlapping confirmed bookings. Adjacent bookings are valid.
3. The booking and its audit entry commit together. A failed audit insert rolls back the reservation.
4. A cancellation gives the oldest compatible request a chance to move off the queue. WebSocket clients refresh after commit.

```mermaid
flowchart LR
  U[Student · Faculty · Admin] --> UI[React + TypeScript]
  UI -->|REST| A[Express]
  A -->|Sessions · reservations · audit| DB[(PostgreSQL)]
  DB -->|LISTEN / NOTIFY| WS[WebSocket server]
  WS -->|Refresh| UI
```

| Faculty review | Audit trail |
| --- | --- |
| ![Lab requests and assigned resources](docs/media/review.png) | ![Reservation and attendance history](docs/media/audit.png) |

Screens use synthetic data. For the standalone tour, open `docs/media/index.html` locally. The tour runs without database credentials. The application itself requires the API and PostgreSQL.

## Run locally on Windows

Open PowerShell in CampusGrid. Node 24 is the tested runtime. After a fresh checkout run the first two commands once.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run local
```

Open [CampusGrid](http://localhost:3000) and choose **New here? Create account**. Register with an email and a password of 12–128 characters. Select a resource and a future time. The calendar uses your device time zone. Use a second signed-in tab to join the waiting list for the same interval. Cancel the first reservation to see promotion.

The local runner seeds nine resources on an empty catalog and keeps PostgreSQL under .local/dev on loopback port 55438. Stop with Ctrl+C. Rebuild after client edits. Never commit .local or .env. The API reads the catalog and occupancy in one query. Request limits are per process. Only account verification and password resets use SMTP.

## Three dashboards in one browser

Sign in using the same origin in all tabs. Click the top-right profile and choose **Add account in new tab** twice to sign in with two more accounts. Choose an existing account from the profile menu to switch only this tab. Sign out of every account when finished on a shared device. Closing a tab retains its session until logout or expiry.

- **Student** — Request faculty access during signup or from the profile menu. Choose a restricted lab to request a reservation.
- **Administrator → People** — Review requests, set roles, deactivate or reactivate accounts. Select Faculty and save to approve, or keep Student and save to decline. Changed access invalidates the affected sessions. You cannot edit yourself.
- **Administrator → Supervision** — Assign one faculty member per resource and optionally restrict labs. Administrators retain oversight.
- **Faculty → Supervision** — Review assigned lab requests. Check-in works only for assigned resources. Nobody can validate their own pass.
- **Staff → Explore** — Choose Weekly class for 1–16 weeks. Assigned supervisors and administrators can also reserve examination and official event slots. Existing confirmed slots always remain protected.

## Staff access
Public registration always creates students. For initial operator provisioning, stop the local server first and use a new email. PowerShell 7 example below. Use faculty for scanner access or admin for management and reporting.

```powershell
$env:ACCOUNT_NAME = 'Campus Operator'
$env:ACCOUNT_EMAIL = 'operator@example.edu'
$env:ACCOUNT_ROLE = 'admin'
$env:ACCOUNT_PASSWORD = Read-Host -MaskInput 'New password (12–128 characters)'
try { npm.cmd run local -- --account } finally { Remove-Item Env:ACCOUNT_PASSWORD }
npm.cmd run local
```

Staff provisioning is insert-only. No default administrator passwords are included. For a configured external database use npm run account after initial schema setup.

## Verification
Run npm test, npm run browser and npm run load sequentially. Browser testing requires a current build and Edge on Windows. All three reset disposable test data. Read [testing](docs/TESTING.md) before configuring external test services.

## Project guide
- [Release checklist, backups and monitoring](docs/RELEASE.md)
- [Portfolio notes and interview practice](docs/PORTFOLIO.md)
- [ISC license](LICENSE)
- [Development sequence and commits](docs/DEVELOPMENT_LOG.md)
- [Architecture and booking flow](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [HTTP and WebSocket contract](docs/API_DOCUMENTATION.md)
- [Deployment and operations](docs/DEPLOYMENT.md)
- [Completion and limitations](docs/PROGRESS.md)
- [Contributor guidance](AGENTS.md)
