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
export function canManage(user: User, resource: { supervisor: number | null }) {
  return (
    user.role === "admin" ||
    (user.role === "faculty" && resource.supervisor === user.id)
  );
}
export function reserve(user: User, v: z.infer<typeof request>) {
  return transaction(async (c) => {
    const r = await lock(c, v.rid);
    ensure(r.active, 409, "Resource unavailable");
    const priority = ["exam", "official"].includes(v.purpose);
    ensure(
      user.role !== "student" || (v.weeks === 1 && v.purpose === "standard"),
      403,
      "Staff only",
    );
    ensure(
      !priority || canManage(user, r),
      403,
      "Only assigned supervisors or administrators can reserve priority slots",
    );
    ensure(
      v.weeks === 1 || v.purpose === "class",
      400,
      "Only classes can repeat",
    );
    const series = v.weeks > 1 ? crypto.randomUUID() : null;
    try {
      new Intl.DateTimeFormat("en", { timeZone: v.zone });
    } catch {
      ensure(false, 400, "Invalid time zone");
    }
    const dates = await c.query(
      "SELECT CASE WHEN i=0 THEN $1::timestamptz ELSE (($1::timestamptz AT TIME ZONE $2::text)+i*interval '7 days') AT TIME ZONE $2::text END AS starts FROM generate_series(0,$3::int-1) i ORDER BY i",
      [v.starts, v.zone, v.weeks],
    );
    const rows = [];
    for (const { starts } of dates.rows) {
      const ends = new Date(+starts + (+v.ends - +v.starts));
      ensure(
        +starts > Date.now() && +starts < Date.now() + 366 * 86400000,
        400,
        "Choose future dates within a year",
      );
      const busy = await overlaps(c, v.rid, starts, ends);
      ensure(
        !busy || (v.wait && !priority && !series),
        409,
        "Slot occupied on " +
          starts.toISOString() +
          ". No reservations created.",
      );
      ensure(
        !(
          await c.query(
            "SELECT 1 FROM bookings WHERE uid=$1 AND rid=$2 AND starts=$3 AND ends=$4 AND status IN ('waiting','confirmed','pending')",
            [user.id, v.rid, starts, ends],
          )
        ).rowCount,
        409,
        "You already requested this time",
      );
      const status =
        r.restricted && !canManage(user, r)
          ? "pending"
          : busy
            ? "waiting"
            : "confirmed";
      const b = (
        await c.query(
          "INSERT INTO bookings(uid,rid,starts,ends,status,purpose,series) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,uid,rid,starts,ends,status,purpose,series",
          [user.id, v.rid, starts, ends, status, v.purpose, series],
        )
      ).rows[0];
      await record(c, user.id, b);
      rows.push(b);
    }
    return { ...rows[0], count: rows.length };
  });
}
export function decide(user: User, bid: number, approve: boolean) {
  return transaction(async (c) => {
    const ref = (await c.query("SELECT rid FROM bookings WHERE id=$1", [bid]))
      .rows[0];
    ensure(ref);
    const resource = await lock(c, ref.rid);
    ensure(canManage(user, resource), 403, "Supervisor access required");
    const b = (
      await c.query(
        "SELECT * FROM bookings WHERE id=$1 AND status='pending' AND starts>clock_timestamp() FOR UPDATE",
        [bid],
      )
    ).rows[0];
    ensure(b, 409, "This request is no longer pending");
    ensure(b.uid !== user.id, 403, "Another reviewer must decide your request");
    const status = !approve
      ? "rejected"
      : (await overlaps(c, b.rid, b.starts, b.ends))
        ? "waiting"
        : "confirmed";
    await c.query("UPDATE bookings SET status=$2 WHERE id=$1", [bid, status]);
    await record(c, user.id, { ...b, status });
    return { status };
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
        `UPDATE bookings SET status='cancelled',ticket=NULL WHERE id=$1 AND (uid=$2 OR $3) AND status IN ('confirmed','waiting','pending') AND ends>clock_timestamp() AND checked IS NULL RETURNING *`,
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
export function checkin(user: User, secret: string) {
  return transaction(async (c) => {
    const ref = (
      await c.query("SELECT uid,rid FROM bookings WHERE ticket=$1", [
        digest(secret),
      ])
    ).rows[0];
    ensure(ref, 409, "Invalid, expired or already used pass");
    ensure(ref.uid !== user.id, 403, "You cannot verify your own pass");
    ensure(
      canManage(user, await lock(c, ref.rid)),
      403,
      "This resource is outside your assignments",
    );
    const b = (
      await c.query(
        `UPDATE bookings SET checked=clock_timestamp(), ticket=NULL WHERE ticket=$1 AND deadline>clock_timestamp() AND status='confirmed' AND checked IS NULL RETURNING id`,
        [digest(secret)],
      )
    ).rows[0];
    ensure(b, 409, "Invalid, expired or already used pass");
    await audit(c, user.id, "check-in", b);
    return b;
  });
}
