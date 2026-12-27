# Deployment runbook

## Local container stack
Install Docker Engine with Compose v2. From the repository root copy .env.example to .env. Set POSTGRES_PASSWORD to a fresh random hexadecimal value before first boot. Use a URL-safe value because Compose interpolates it into DATABASE_URL. Use docker compose up --build -d --wait and open http://localhost:3000. Verify /api/health and docker compose logs app. Stop with docker compose down to retain the database volume.

Compose keeps PostgreSQL and Redis off published ports. The application binds the host loopback interface. The Dockerfile builds the client, checks types, prunes development dependencies and runs Node as an unprivileged user. Startup creates missing tables. Apply schema migrations separately when changing existing columns.

## Configuration
| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Direct PostgreSQL connection for npm start. Compose supplies its own |
| REDIS_URL | Dedicated Redis database. Required by production. Compose supplies its own |
| NODE_ENV | Set production for secure cookies and production checks |
| APP_ORIGIN | Exact browser origin including protocol, without trailing slash |
| PROXY_HOPS | 0 for direct access, 1 behind the single Caddy gateway |
| SEED | true loads examples into an empty catalog |
| SMTP_URL, MAIL_FROM | Authenticated SMTP transport URL and verified sender |
| HOST, PORT | Direct Node binding, default 127.0.0.1 and 3000 |
| DOMAIN | Public hostname for Caddy |

Use a dedicated service account and encrypted SMTP endpoint. Percent-encode credentials in URLs. Production requires SMTP_URL, MAIL_FROM and an HTTPS APP_ORIGIN. In development set VERIFY_EMAIL=true to require verification. With SMTP disabled locally, booking notices remain in mail. Inspect existing queued recipients before enabling delivery. Monitor attempts >= 6 where sent is null. Set retention and backup policies. See [release operations](RELEASE.md).

## Cloud VM with HTTPS
1. Provision an authorized Linux VM with Docker and Compose v2. Point DNS at it. Expose 80 and 443, restrict SSH to authorized sources and keep data services private.
2. Place the repository under /opt/campusgrid with an owner-readable .env. Set NODE_ENV=production, DOMAIN to the hostname, APP_ORIGIN to its HTTPS origin, PROXY_HOPS=1, SEED=false, a unique database password and the mail configuration. Protect the deployment account because Docker access is privileged.
3. Run docker compose --profile public up -d --build --wait. Caddy terminates HTTPS and proxies HTTP and WebSockets to app. Check the public health route, a test session, live updates and a test email. Validate recovery from backup before real enrollment.
4. Provision each staff account with ACCOUNT_NAME, ACCOUNT_EMAIL, ACCOUNT_PASSWORD and ACCOUNT_ROLE exported temporarily in a trusted shell. Use docker compose exec -e ACCOUNT_NAME -e ACCOUNT_EMAIL -e ACCOUNT_PASSWORD -e ACCOUNT_ROLE app npm run account. Clear credentials afterward. Valid roles are faculty and admin.

## GitHub Actions
The workflow verifies pushes, pull requests and manual runs using PostgreSQL 17, Redis 7, Chromium and a Docker build. Configure a protected production environment with SSH_KEY, SSH_TARGET (user@host), KNOWN_HOSTS verified out of band and the PUBLIC_URL variable. The host must already have /opt/campusgrid and its production .env. A manual workflow dispatch on main transfers the tested Git revision, builds on the VM and checks the public health endpoint. A push alone cannot initiate deployment.

For rollback, preserve a database backup, restore the prior compatible release into the deployment directory, rebuild with the same Compose command and smoke-test. Review schema compatibility before reverting. Never remove production volumes during rollback.

## Verification boundary
The [GitHub Actions verification](https://github.com/Siddhi-arch/CampusGrid/actions/runs/52070899921) passed the build, Redis and PostgreSQL integration tests, Chromium flow, Docker build, container health check and isolated restore. The public gateway, DNS, external SMTP and production deploy job were not exercised.
