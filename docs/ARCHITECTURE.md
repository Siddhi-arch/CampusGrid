# Architecture

## Runtime
One Node process serves Vite's dist assets, the /api router and WebSocket upgrades on /live. src/main.tsx handles session bootstrap and login. Dashboard.tsx loads role-specific navigation, catalog pages, reservations and reports. dialogs.tsx implements local date selection, editing and camera scanning. api.ts contains the shared HTTP helper, types and date formatting.

The browser uses an opaque HttpOnly, SameSite Strict session cookie. Production adds Secure. Passwords use asynchronous scrypt with independent salts. The server stores SHA-256 digests of randomly generated session and ticket secrets. Every protected HTTP request reads current roles from PostgreSQL. Express applies Helmet, bounded JSON parsing, origin checks on browser writes, Zod validation and IP rate limits. Registration ignores role input. An operator provisions the initial admin. Administrators can promote existing accounts.

## Reservation path
1. POST /api/bookings parses an offset-aware interval. The handler passes the authenticated account ID into reserve.
2. transaction checks out one pg client for BEGIN through COMMIT or ROLLBACK. lock takes SELECT FOR UPDATE on the resource. All booking writers and archive operations use the same lock order. Reads following lock acquisition see committed changes at READ COMMITTED.
3. overlaps tests existing start < requested end and existing end > requested start. A conflict returns 409 or inserts a waiting row if requested. The partial GiST exclusion constraint independently rejects conflicting confirmed writes, including direct SQL.
4. record writes audit and email rows on that client. PostgreSQL delivers the notification only on commit. The HTTP handler returns after commit. Failures roll back all three writes.
5. cancel locks the resource, verifies ownership or admin access and changes the row. It scans waiting IDs oldest first, confirming every future request that fits. A blocked long request does not prevent a shorter compatible one. The worker marks stale waiting entries expired.
6. One dedicated LISTEN connection per process receives changes. Each authenticated socket gets only a refresh signal. Clients refetch protected views and also poll every 30 seconds for clock-driven changes and recovery.

## Check-in
An owner can request a pass 15 minutes before start through end. Each issue replaces the previous digest. Staff submit the QR payload or paste its value. One conditional UPDATE checks expiration, status and unused state, writes checked and clears ticket. Concurrent scanners compete for one row. Only the winner commits an audit event. A pass is a bearer credential until consumed or expired.

## Operations and tradeoffs
Redis caches six-row catalog pages for 30 seconds with a version key invalidated on edits. Current occupancy always comes from PostgreSQL. A Redis Lua counter sets expiration on first use per minute. Production requires Redis. Local mode permits memory counters and uncached catalog reads.

Every 15 seconds tick leases up to ten pending messages using SKIP LOCKED. SMTP runs outside the booking transaction. Failures retry after ten minutes, capped at six attempts. Delivery is at least once in design and duplicates are possible after a crash. Without SMTP, mail remains queued.

Each resource is exclusive regardless of capacity. Utilization uses reserved hours clipped to a rolling 720-hour window, with separate check-in counts. Queue scans trade throughput for deterministic promotion. Larger campuses should measure queue length, pool saturation and WebSocket fan-out before scaling.

## Account and approval boundaries

Browser tabs use a separate random selector in sessionStorage. Each selector names an HttpOnly cookie containing its own opaque session secret. The selector alone cannot authorize a request. All signed-in accounts in one browser profile are accessible from the account picker. Use separate browser profiles for separate people. A role or activation change revokes the target sessions. Subsequent protected reads return 401 and clear the dashboard.

Restricted lab requests by non-supervisors enter pending, which does not hold the interval. Assigned reviewers and admins act under the resource lock. Approval confirms a free interval or queues an occupied interval. Rejected requests cannot be reused. Supervisor reassignment applies to pending decisions. Pre-existing confirmations and waiting entries remain valid. Priority means a supervisor can reserve open slots ahead of pending requests. No confirmed booking is displaced.

The weekly class engine expands calendar dates in PostgreSQL using the requested zone, preserving local start time and elapsed duration. One resource lock and transaction cover all inserts. A conflict rolls back the whole series. The shared series UUID links occurrences. Later decisions and cancellations are individual.
