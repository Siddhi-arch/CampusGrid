# What if email fails during a booking?

**One-minute explanation.** A student submits a time interval. The API locks the resource while checking availability. PostgreSQL also enforces the overlap rule, even if another code path skips the check. The same transaction stores the booking, the audit entry and a message to deliver. A timer sends email after the transaction commits. An SMTP outage can delay the message while the student keeps the reservation.

## Reproduce the failure

Run `npm test` from CampusGrid. Open [the tests](../tests/engine.test.ts) and predict the database state after each step.

1. Thirty-two requests for the same account and slot arrive together. One succeeds, 31 conflict and the outbox contains one notice. A different student could join the waiting list.
2. A database check deliberately rejects an outbox insert. The booking and audit disappear too. Find the shared client in [record](../server/booking.ts) and the rollback in [transaction](../server/db.ts).
3. The test sender throws. The booking remains. A second immediate poll sends nothing. Advance the due time and race two senders. Only one claims the message.
4. Run `npm run build` and `npm run browser` for the full stack with a local SMTP inbox. The Pages demo runs entirely in the browser.

## Follow-up questions

**Why can two adjacent bookings share 11 am?** The start is included and the end is excluded. A booking ending at 11 releases the room exactly when the next one begins.

**Why use a table?** Saving the message inside the booking transaction closes the gap where a crash after commit could lose the notification. The [worker](../server/services.ts) claims up to ten rows every 15 seconds using row locks and SKIP LOCKED. It moves the due time forward ten minutes before releasing locks and contacting SMTP.

**Can a message arrive twice?** Yes. SMTP may accept it just before the process crashes while recording success. Six claims are allowed. Investigate unsent rows with six attempts. Successful rows are removed after seven days. A status email records an event. The current booking screen is authoritative.

**Practice change.** On paper, replace the ten-minute delay with zero. Explain why a slow send could be picked up again on the next tick. Then draw the transaction boundary and mark where the network call belongs.
