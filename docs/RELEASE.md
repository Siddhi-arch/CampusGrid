# Release checklist

## Public preview
The [public demo](https://siddhi-arch.github.io/CampusGrid/) uses the existing React components with a browser-local data adapter. It never connects to the application API, database or SMTP service. Demo passes and permissions are simulations. Users sharing a browser profile can see one another's example data. Use synthetic information only. The screenshot tour lives under /tour/.

To update Pages, run the manual **Publish interactive demo and tour** workflow on main. It builds demo-dist and includes docs/media under tour/. Verify the published URL using node tests/demo.mjs https://siddhi-arch.github.io/CampusGrid/. Do not advertise it as a shared booking service.

## Source and credentials
Before publishing, check the owner, visibility, attribution and ISC license. Push the existing main branch with its history only to the approved destination. Do not upload .local, .env, test mail, database dumps or node_modules. The repository's CI workflow tests PostgreSQL, Redis, the browser flow and container startup. Review the actual run before adding a passing badge.

## Production service
Follow [deployment](DEPLOYMENT.md). Production startup requires an HTTPS origin, Redis, SMTP_URL and MAIL_FROM. Configure a fresh database with SEED=false. Never transfer demo credentials to a public installation. Accounts are created as students with verification pending. Staff provisioned by CLI can use the resend link to verify their mailbox. Existing unverified users must also verify.

Use an authenticated SMTP provider with a verified sender. Test delivery to an authorized address before opening registration. Reset and verification tokens expire after 20 minutes and only the latest link of each kind remains valid. Recovery links go directly to SMTP and are never placed in the booking outbox.

## Monitoring and backups
The Windows development snapshot helper requires PowerShell 7.4+ and a stopped development cluster. Run pwsh -File ops/backup-local.ps1 from the project root. It compresses the local database and connection secret in memory, protects both with Windows DPAPI for the current Windows user, then reads every archived entry back. The encrypted file is under .local/backups and is excluded from Git. It is a local recovery aid tied to that Windows profile. For recovery, decrypt with the same profile, extract to a separate empty directory, place local-connection-secret alongside the extracted data directory as secret and use matching PostgreSQL binaries on an isolated port. Never overwrite the live cluster. The archive includes local sessions. Invalidate restored credentials and review queued mail before any shared use.

Run node ops/check.mjs from an external monitor with PUBLIC_URL set to the HTTPS origin. Alert on nonzero exit. Use GET /api/operations with an administrator session for pool pressure, uptime, Redis readiness and pending or failed mail counts. An SMTP configuration flag does not prove deliverability.

Run these on the Linux Compose host from the repository root.

```sh
file=$(sh ops/backup.sh)
sh ops/restore-check.sh "$file"
```

The backup excludes transient sessions and access links. The restore test creates its own temporary database and removes it after the test. It checks overlap and transient tables. The production database is never a restore target in this script. Dumps still contain private information, password hashes and mail. Restrict permissions, encrypt storage and copy to a controlled off-site location. Set BACKUP_DIR to a protected directory. Schedule backups with host cron only after agreeing on frequency, retention and storage ownership. Alert on failure and run restore drills regularly.

For disaster recovery, restore the verified archive into a new empty database, invalidate any remaining passes, review the outbox, point a staging service to it and validate before switching production over. Keep the original database until recovery is accepted.
