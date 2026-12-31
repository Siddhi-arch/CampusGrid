# Local setup

Run npm ci, npm run build and npm run local with Node 24. The launcher starts embedded PostgreSQL. Use http://localhost:3000. Stop with Ctrl+C. See the [README](../README.md) for account creation.

For containers, copy .env.example to a new private .env, set a URL-safe POSTGRES_PASSWORD and use docker compose up --build. Keep the default loopback binding. Run a single API because rate limits are local to its process. Public hosting requires separate TLS termination, HTTPS APP_ORIGIN, verified SMTP settings and secure proxy configuration. See [release notes](RELEASE.md).

## Optional HTTPS host

Use a fresh host with Docker Compose and DNS pointing a domain at it. Allow ports 80 and 443. Use a new Compose project so no development volume is reused. In a private .env set CAMPUS_DOMAIN to the bare hostname, POSTGRES_PASSWORD to a fresh URL-safe secret, SMTP_URL to the provider connection string and MAIL_FROM to a verified sender. The override forces production mode, one trusted proxy, verification and no demo seed.

```sh
docker compose -p campusprod -f compose.yaml -f compose.https.yaml config --quiet
docker compose -p campusprod -f compose.yaml -f compose.https.yaml up -d --build
docker compose -p campusprod -f compose.yaml -f compose.https.yaml ps
```

Check /api/health over HTTPS for an ok response. Provision the first admin with the four ACCOUNT variables described in the README using the app container and `npm run account`. Verify the mailbox and create a resource. Confirm a test booking, WebSocket refresh and email delivery before inviting users. The worker queues notices without SMTP. Use a separate test database to avoid delivering historical development notices when enabling SMTP. The old mail table is ignored.
