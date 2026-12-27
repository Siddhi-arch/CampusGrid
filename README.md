# CampusGrid
A shared resource reservation service with a React and TypeScript client, Express REST API, PostgreSQL booking engine, Redis acceleration, WebSocket refresh and SMTP notifications.

## Run locally on Windows

Open PowerShell in CampusGrid. Node 24 is the tested runtime. Dependencies and the web build are already present in this workspace. After a fresh checkout run the first two commands once.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run local
```

Open [CampusGrid](http://localhost:3000) and choose **New here? Create account**. Register with an email and a password of 12–128 characters. Select a resource and a future time. The calendar uses your device time zone. Use a second browser profile to join the waiting list for the same interval. Cancel the first reservation to see promotion.

The local runner seeds nine resources on an empty catalog and keeps PostgreSQL under .local/dev on loopback port 55438. Stop with Ctrl+C. Rebuild after client edits. Never commit .local or .env. The default local mode uses process-local request limits and keeps email queued. Compose enables Redis. See [deployment](docs/DEPLOYMENT.md) for SMTP and public hosting.

## Staff access
Public registration always creates students. To add staff, stop the local server first and use a new email. PowerShell 7 example below. Use faculty for scanner access or admin for management and reporting.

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
- [Development sequence and commits](docs/DEVELOPMENT_LOG.md)
- [Architecture and booking flow](docs/ARCHITECTURE.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [HTTP and WebSocket contract](docs/API_DOCUMENTATION.md)
- [Deployment and operations](docs/DEPLOYMENT.md)
- [Completion and limitations](docs/PROGRESS.md)
- [Contributor guidance](AGENTS.md)
