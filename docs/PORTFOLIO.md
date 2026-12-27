# CampusGrid · Portfolio kit

## LinkedIn post

What happens when 32 booking requests hit the same lab at once?

I tested that scenario in CampusGrid, a full-stack project I built with AI assistance for managing shared campus resources. In a local test of 32 simultaneous requests for one slot, one reservation succeeded and 31 returned a conflict.

The part I found most interesting was getting the database to enforce the rule. A PostgreSQL exclusion constraint prevents overlapping confirmed reservations even when a write bypasses the application. The booking, audit event and notification queue entry also share one transaction.

The attached walkthrough follows a student requesting a restricted lab, a faculty member approving it and an administrator checking the attendance history. It also shows what happens when someone tries to reuse the same QR pass.

I used React, TypeScript, Express, PostgreSQL and WebSockets. I tested the workflows locally with Playwright and a disposable PostgreSQL instance.

How would you handle a student who joins a waiting list and then misses the newly available slot?

https://github.com/Siddhi-arch/CampusGrid

Try the interactive browser-only demo with sample data at https://siddhi-arch.github.io/CampusGrid/

#FullStackDevelopment #PostgreSQL #TypeScript #SoftwareEngineering #CampusGrid

## Posting notes

Attach [CampusGrid.mp4](media/CampusGrid.mp4). The silent walkthrough is 72 seconds and uses synthetic accounts. The [resource finder](media/explore.png) works as a cover. Add repository and demo links only after checking them in a signed-out browser. Never share personal credentials, live QR codes, private email addresses or the local database.

## Resume entry

**CampusGrid | React, TypeScript, Express, PostgreSQL, WebSockets**

- Implemented resource reservations with role-based approvals, recurring classes, queue promotion and single-use QR attendance.
- Enforced conflict prevention with PostgreSQL row locks and a GiST exclusion constraint. Verified exactly one successful reservation in a 32-request same-slot test.
- Tested multi-account sessions, access revocation and email recovery with Playwright, PostgreSQL and a local SMTP capture server.

## Short project description

CampusGrid coordinates resource bookings across students, faculty and administrators. It handles contested bookings in PostgreSQL and tracks attendance separately from reserved time.

## Interview practice

**Why enforce conflicts twice?** The row lock coordinates normal API writers. The database constraint also protects against another process or a code path that misses the application-level check.

**Could adjacent classes conflict?** The time range includes its start and excludes its end. A class ending at 11 leaves the 11 o’clock slot available.

**How does the queue work?** Cancellation locks the resource and scans waiting requests in insertion order. Each request that still fits is promoted. This can favor short requests, so measuring long-request starvation would be worthwhile.

**What happens when email fails?** An outbox row commits with the booking. SMTP delivery happens later, with retries and a maximum attempt count. A crash after sending and before recording success can produce duplicate mail.

**How do you prevent QR replay?** Only the digest is stored. A conditional update checks the deadline, ownership rules and unused state, then marks attendance and clears the digest. Two scanners cannot both consume the same ticket.

**What if the WebSocket disconnects?** The client reconnects and reloads protected data. Periodic polling also covers time-driven status changes.

**Why separate bookings from check-ins?** A booked room can remain empty. Elapsed reservation hours indicate capacity allocated, while check-ins are evidence of attendance. Neither measures actual occupancy duration.

**How do tabs stay independent?** Each tab stores a selector in sessionStorage and the login secret stays in an HttpOnly cookie. These tabs belong to the same browser profile, so they are unsuitable as a security boundary between people.

**What did the benchmark prove?** Correctness in a short, local contention workload. The throughput includes rejected requests. It does not establish production capacity or the number of concurrent human users.

**What would you improve before institutional rollout?** Verify infrastructure, run longer tests with realistic traffic, define backup retention and recovery targets, integrate campus identity, and measure notification and waiting-list delays.
