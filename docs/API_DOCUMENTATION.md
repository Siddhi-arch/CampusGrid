# API documentation

All paths below are relative to /api. Send application/json with every POST, including an empty object for actions without parameters. Retain the cg cookie. Browser origins must match APP_ORIGIN or the local HTTP host. Authenticated responses use no-store. The general budget is 300 requests per IP per minute. Login and registration together allow 15 per IP per minute.

| Method and path | Access | Inputs and results |
| --- | --- | --- |
| GET /health | Public | Database and configured cache connectivity, returns ok |
| POST /register | Public | name, email, password. Creates a student. Verification mode returns 202 with verificationPending and no session until login |
| POST /access/request | Public | email and kind (verify or reset). Returns generic acceptance when mail is configured |
| POST /access/complete | Public | kind, single-use code and new password for reset. Reset revokes sessions and outstanding passes |
| GET /operations | Admin | Process uptime, database pool, Redis readiness and mail queue counts |
| POST /login | Public | email, password. Returns id, name, email and role with session cookie |
| POST /logout | Session | Invalidates this session and clears cookie |
| GET /me | Session | Current user and role |
| GET /resources | Session | page starts at 1, search matches name or location, category uses exact match. Six rows per page including total and optional busy end time. Admin all=yes includes archived rows |
| POST /resources | Admin | name, category, location, positive integer capacity and boolean active. Returns created resource |
| POST /resources/:id | Admin | Same complete body. active=false archives |
| GET /availability | Session | rid, starts and ends. Returns confirmed intervals overlapping the requested range without identities |
| GET /bookings | Session | Up to 500 personal rows. Admin all=yes includes everyone |
| POST /bookings | Session | rid, starts, ends, optional wait boolean. 201 with booking id, uid, rid, starts, ends and status |
| POST /bookings/:id/cancel | Owner or admin | Cancels and promotes compatible waiting requests |
| POST /bookings/:id/pass | Owner | Returns secret and deadline for a confirmed reservation within its check-in window |
| POST /check-in | Faculty or admin | secret containing 64 characters. Returns booking id on first valid use |
| GET /analytics | Admin | Per-resource name, bookings, visits and hours over the last 720 hours |
| GET /audit | Admin | 100 most recent events including actor email |

Supported categories are Laboratory, Equipment, Sports, Seminar hall, Meeting room and Other. Resource names are unique. Names and locations must be at least two characters. Passwords must be 12–128 characters.

## Example booking body
Use ISO 8601 timestamps with Z or explicit offset. Choose a future start less than 366 days away and an end within 24 hours. The same interval limit applies to availability queries.

```json
{
  "rid": 1,
  "starts": "2027-01-12T09:00:00+05:30",
  "ends": "2027-01-12T10:00:00+05:30",
  "wait": true
}
```

wait=true allows queuing when occupied. An available interval confirms immediately. Encode query parameters with URLSearchParams to preserve positive offsets.

## Errors and live events
Failures return JSON with an error string. Typical statuses include 400 validation, 401 unauthenticated, 403 role or origin denied, 404 missing, 409 conflict or expired pass, 413 oversized body, 429 rate limit and 500 service failure. Refresh availability after conflicts.

Open a same-origin WebSocket at /live with the session cookie. A refresh text frame signals committed changes. Refetch relevant endpoints. The server accepts no client application messages. Reconnect and refresh after disconnection.

## Roles and tabs · 0d6f1a6

Send X-Account with value new on login or signup for an independent cookie. Save the returned slot in sessionStorage and send X-Account with that value on subsequent requests. Connect to /live?slot= followed by that same selector. The original cg cookie still works when the selector is empty. GET /accounts lists valid signed-in profiles for this cookie jar. POST /logout clears the selected session.

| Endpoint | Contract |
| --- | --- |
| POST /faculty-request | Student requests review. Signup also accepts requestFaculty boolean |
| GET /users | Admin reads users, role, active and requested |
| POST /users/:id | Admin saves role and active for another account, resolving any pending access request |
| GET /supervision | Staff retrieve assigned resources and pending requests. Admin sees all |
| POST /supervision/:id | Admin supplies supervisor as faculty user ID or null and restricted as boolean |
| POST /bookings/:id/decision | Supervisor or admin sends approve boolean for someone else's pending request |
| POST /bookings | Additional fields purpose (standard, class, exam, official), weeks (1–16), zone (IANA time zone). Response includes first booking, series and count |

Restricted requests can return pending. Approving an occupied interval returns waiting. Rejection returns rejected. Self-check-in and out-of-scope verification return 403. Staff can use class. Exam and official require supervisor or admin access.

GET /audit orders the most recent 100 events by created and id descending. Alongside the original event it returns actor_name, email, booking_id, resource_name, booked_for, supervisor_name and target_email where applicable. Joined names reflect current records. Use action for the historical outcome.
