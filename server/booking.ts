import { z } from "zod";
import {
  transaction,
  ensure,
  audit,
  digest,
  token,
  type Client,
} from "./db.js";
import { request } from "./validation.js";
export * from "./validation.js";
export type User = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "student" | "faculty";
};
export async function lock(c: Client, rid: number) {
  const resource = (
    await c.query("SELECT * FROM resources WHERE id=$1 FOR UPDATE", [rid])
  ).rows[0];
  ensure(resource);
  return resource;
}
async function overlaps(c: Client, rid: number, start: Date, end: Date) {
  return (
    await c.query(
      "SELECT 1 FROM bookings WHERE rid=$1 AND status='confirmed' AND starts<$3 AND ends>$2 LIMIT 1",
      [rid, start, end],
    )
  ).rowCount;
}
async function record(c: Client, actor: number, b: any) {
  await audit(c, actor, b.status, { booking: b.id, resource: b.rid });
  await c.query(
    `INSERT INTO mail(recipient,body) SELECT email, $3 || ' · ' || name_resource || ' · ' || $4 FROM users CROSS JOIN (SELECT name name_resource FROM resources WHERE id=$1) r WHERE users.id=$2`,
    [
      b.rid,
      b.uid,
      "Booking #" + b.id + " " + b.status,
      b.starts.toISOString() + " to " + b.ends.toISOString(),
    ],
  );
}
export function reserve(uid: number, v: z.infer<typeof request>) {
  return transaction(async (c) => {
    ensure((await lock(c, v.rid)).active, 409, "Resource unavailable");
    ensure(
      +v.starts > Date.now() && +v.starts < Date.now() + 366 * 86400000,
      400,
      "Select a future time within one year",
    );
    const busy = await overlaps(c, v.rid, v.starts, v.ends);
    ensure(!busy || v.wait, 409, "Time occupied. Join the waiting list.");
    const b = (
      await c.query(
        "INSERT INTO bookings(uid,rid,starts,ends,status) VALUES($1,$2,$3,$4,$5) RETURNING id,rid,uid,starts,ends,status",
        [uid, v.rid, v.starts, v.ends, busy ? "waiting" : "confirmed"],
      )
    ).rows[0];
    await record(c, uid, b);
    return b;
  });
}
export function cancel(user: User, bid: number) {
  return transaction(async (c) => {
    const ref = (await c.query("SELECT rid FROM bookings WHERE id=$1", [bid]))
      .rows[0];
    ensure(ref);
    await lock(c, ref.rid);
    const b = (
      await c.query(
        `UPDATE bookings SET status='cancelled',ticket=NULL WHERE id=$1 AND (uid=$2 OR $3) AND status IN ('confirmed','waiting') AND ends>clock_timestamp() AND checked IS NULL RETURNING *`,
        [bid, user.id, user.role === "admin"],
      )
    ).rows[0];
    ensure(b, 409, "Booking cannot be cancelled");
    await record(c, user.id, b);
    const queue = await c.query(
      "SELECT * FROM bookings WHERE rid=$1 AND status='waiting' ORDER BY id FOR UPDATE",
      [b.rid],
    );
    for (const w of queue.rows) {
      if (await overlaps(c, w.rid, w.starts, w.ends)) continue;
      const promoted = (
        await c.query(
          "UPDATE bookings SET status='confirmed' WHERE id=$1 AND starts>clock_timestamp() RETURNING *",
          [w.id],
        )
      ).rows[0];
      if (promoted) await record(c, user.id, promoted);
    }
    return { ok: true };
  });
}
export function issue(uid: number, bid: number) {
  return transaction(async (c) => {
    const secret = token();
    const result = await c.query(
      `UPDATE bookings SET ticket=$3,deadline=least(ends,clock_timestamp()+interval '5 minutes')
 WHERE id=$1 AND uid=$2 AND checked IS NULL AND status='confirmed' AND clock_timestamp()>=starts-interval '15 minutes' AND ends>clock_timestamp() RETURNING deadline`,
      [bid, uid, digest(secret)],
    );
    ensure(
      result.rowCount,
      409,
      "Passes open 15 minutes before the booking and close at its end",
    );
    return { secret, deadline: result.rows[0].deadline };
  });
}
export function checkin(actor: number, secret: string) {
  return transaction(async (c) => {
    const b = (
      await c.query(
        `UPDATE bookings SET checked=clock_timestamp(), ticket=NULL WHERE ticket=$1 AND deadline>clock_timestamp() AND status='confirmed' AND checked IS NULL RETURNING id`,
        [digest(secret)],
      )
    ).rows[0];
    ensure(b, 409, "Invalid, expired or already used pass");
    await audit(c, actor, "check-in", b);
    return b;
  });
}
