# Database schema

[server/schema.sql](../server/schema.sql) is the authoritative bootstrap script. Startup applies CREATE IF NOT EXISTS. [server/seed.sql](../server/seed.sql) runs only when seeding is enabled and the resource table is empty. The staff upgrade adds columns and extends the booking status check on startup.

| Table | Keys and important values |
| --- | --- |
| users | Serial id, unique normalized email, name, salted password, constrained role |
| sessions | Digest token primary key, uid → users, seven-day expires |
| resources | Serial id, unique name, location, category, positive capacity, active |
| bookings | Serial id, uid → users, rid → resources, starts, ends, status, checked, unique ticket digest, deadline |
| audit | Bigserial id, actor → users, action, JSONB detail, created |
| mail | Serial id, recipient, body, attempts, due, sent |

## Invariants
All reservation times use timestamptz. The database rejects ends <= starts. prevent_overlap compares int4range(rid,rid,'[]') and tstzrange(starts,ends,'[)') with the GiST overlap operator on both dimensions for confirmed rows. Singleton integer ranges keep different resources independent without btree_gist. End-exclusive bounds permit an 11 AM start immediately after a booking ending at 11 AM. The single_request partial unique index covers identical active requests by the same user. Queue and history indexes support ordered scans.

A confirmed reservation can be cancelled until its end unless checked in. Waiting rows can become confirmed, cancelled or expired. Past confirmed reservations stay confirmed for reporting. Archival preserves foreign keys and is rejected for resources with outstanding reservations. Deleting user records or historical bookings is not exposed through HTTP.

## Integrity check
This query should always return zero rows.

```sql
SELECT a.id, b.id
FROM bookings a JOIN bookings b ON a.rid=b.rid AND a.id<b.id
WHERE a.status='confirmed' AND b.status='confirmed'
  AND a.starts<b.ends AND b.starts<a.ends;
```

Limit database credentials to the service and operators. Schedule backups and restore drills. Audit and notification data contain identifiable information. Define retention and access rules before enrolling real users.

## Account links
users.verified tracks mailbox confirmation. access_links stores one SHA-256 digest per user and purpose (reset or verify), with a 20-minute expiry. Successful redemption deletes the link in the same transaction as the account change. SMTP sends the token in a URL fragment directly. No raw reset token is written to the booking outbox.

## Staff upgrade

users.active controls login and users.requested indicates a pending faculty request. resources.supervisor references users and may be null for admin-only supervision. resources.restricted activates lab review. bookings.purpose records standard, class, exam or official. Weekly occurrences share bookings.series (UUID). Pending requests have a separate unique partial index. The original confirmed-only GiST exclusion remains intact. Rejected and expired requests are retained.
