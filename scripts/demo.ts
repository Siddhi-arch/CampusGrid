// Run once against the running local development instance. Never reads DATABASE_URL from a deployment.
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
process.env.DATABASE_URL =
  "postgres://postgres:" +
  readFileSync(".local/dev/secret", "utf8").trim() +
  "@127.0.0.1:55438/postgres";
const { db, transaction, hash } = await import("../server/db.js");
const tag = "campus-demo-v1";
const min = 60000;
const now = Date.now();
function at(day: number, hour: number) {
  const d = new Date(now);
  d.setDate(d.getDate() + day);
  d.setHours(hour, 0, 0, 0);
  return +d;
}
try {
  await transaction(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(371104)");
    if (
      (
        await c.query("SELECT 1 FROM audit WHERE detail->>'demo'=$1 LIMIT 1", [
          tag,
        ])
      ).rowCount
    ) {
      console.log("Demo already loaded. No changes.");
      return;
    }
    const people: number[] = [];
    for (const role of ["student", "faculty", "admin"]) {
      const u = await c.query(
        "SELECT id FROM users WHERE email=$1 AND role=$2",
        [role + "@campusgrid.test", role],
      );
      if (!u.rowCount) throw Error("Missing demo " + role);
      people.push(u.rows[0].id);
    }
    const resources = (
      await c.query(
        "SELECT id,name FROM resources WHERE active ORDER BY id FOR UPDATE",
      )
    ).rows;
    function resource(name: string): number {
      const r = resources.find((x) => x.name === name);
      if (!r) throw Error("Missing resource " + name);
      return r.id;
    }
    for (const name of [
      "Aarav Shah",
      "Neha Kapoor",
      "Isha Nair",
      "Rohan Mehta",
      "Tara Bose",
      "Kabir Rao",
      "Aditi Sen",
      "Dev Joshi",
      "Meera Pillai",
      "Anil Das",
      "Kavya Roy",
      "Vikram Jain",
    ]) {
      const email = name.toLowerCase().replace(" ", ".") + "@campusgrid.test";
      const role = people.length >= 11 ? "faculty" : "student";
      const row = await c.query(
        "INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING id",
        [name, email, await hash(randomBytes(32).toString("hex")), role],
      );
      people.push(row.rows[0].id);
    }
    const occupied = (
      await c.query(
        "SELECT uid,rid,starts,ends FROM bookings WHERE status='confirmed'",
      )
    ).rows;
    const events: {
      actor: number;
      action: string;
      detail: object;
      created: Date;
    }[] = [];
    let seed = 720;
    const rand = (n: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % n;
    };
    async function add(
      user: number,
      name: string,
      start: number,
      duration: number,
      status = "confirmed",
      attended = false,
    ) {
      const uid = people[user],
        rid = resource(name),
        starts = new Date(start),
        ends = new Date(start + duration * min);
      if (
        status === "confirmed" &&
        occupied.some(
          (x) =>
            (x.uid === uid || x.rid === rid) &&
            x.starts < ends &&
            x.ends > starts,
        )
      )
        return false;
      const checked = attended ? new Date(start + (rand(13) - 4) * min) : null;
      const row = await c.query(
        "INSERT INTO bookings(uid,rid,starts,ends,status,checked) VALUES($1,$2,$3,$4,$5,$6) RETURNING id",
        [uid, rid, starts, ends, status, checked],
      );
      const booking = row.rows[0].id;
      if (status === "confirmed") occupied.push({ uid, rid, starts, ends });
      const created = new Date(
        Math.min(
          now - (5 + rand(240)) * min,
          start - (12 + rand(72)) * 60 * min,
        ),
      );
      const detail = { demo: tag, booking, resource: rid };
      events.push({
        actor: uid,
        action:
          status === "cancelled"
            ? "confirmed"
            : status === "expired"
              ? "waiting"
              : status,
        created,
        detail,
      });
      if (checked)
        events.push({
          actor: people[user === 1 ? 2 : 1],
          action: "check-in",
          created: checked,
          detail,
        });
      if (status === "cancelled" || status === "expired")
        events.push({
          actor: uid,
          action: status,
          created: new Date(start - (status === "cancelled" ? 120 : 0) * min),
          detail,
        });
      return booking;
    }
    const schedule: [string, number, number, number][] = [
      ["Robotics Lab", 9, 180, 90],
      ["Orion Hall", 10, 120, 36],
      ["North Court", 7, 90, 65],
      ["Design Studio", 10, 120, 55],
      ["Cinema Camera", 9, 240, 42],
      ["Networks Lab", 9, 180, 79],
      ["Maple Room", 10, 60, 71],
      ["Badminton Court", 7, 90, 86],
      ["Laser Projector", 9, 120, 45],
    ];
    for (let day = -29; day < 0; day++) {
      const weekday = new Date(at(day, 12)).getDay();
      for (const [name, hour, duration, prob] of schedule) {
        const sport = name.includes("Court");
        if (!sport && weekday === 0) continue;
        for (const h of [hour, sport ? 17 : 14]) {
          if (rand(100) >= prob) continue;
          const user = rand(people.length);
          const cancelled = rand(100) < 8;
          const ok = await add(
            user,
            name,
            at(day, h),
            duration,
            cancelled ? "cancelled" : "confirmed",
            !cancelled && rand(100) < 86,
          );
          if (ok && !cancelled && rand(100) < 6)
            await add(
              (user + 1) % people.length,
              name,
              at(day, h),
              duration,
              "expired",
            );
        }
      }
    }
    const current = Math.floor(now / min) * min - 5 * min;
    const pass = await add(0, "Robotics Lab", current, 120);
    await add(1, "Networks Lab", current - 30 * min, 120, "confirmed", true);
    await add(2, "Maple Room", current - 20 * min, 60, "confirmed", true);
    for (const [day, hour, name, owner, queue] of [
      [1, 10, "Orion Hall", 1, [0, 3]],
      [1, 15, "Design Studio", 0, [1]],
      [2, 11, "Robotics Lab", 2, [4, 5]],
      [3, 16, "Badminton Court", 0, [2]],
      [4, 9, "Networks Lab", 1, [6]],
      [5, 14, "Maple Room", 2, []],
    ] as const) {
      if (await add(owner, name, at(day, hour), 120)) {
        const placed = events.at(-1)!;
        placed.created = new Date(now - 240 * min);
        let offset = 120;
        for (const user of queue) {
          await add(user, name, at(day, hour), 120, "waiting");
          events.at(-1)!.created = new Date(now - offset * min);
          offset -= 30;
        }
      }
    }
    for (let day = 1; day <= 7; day++)
      for (const [name, hour, duration] of schedule) {
        if (rand(100) < 50)
          await add(3 + rand(12), name, at(day, hour), duration);
      }
    for (const e of events.sort((a, b) => +a.created - +b.created)) {
      await c.query(
        "INSERT INTO audit(actor,action,detail,created) VALUES($1,$2,$3,$4)",
        [e.actor, e.action, e.detail, e.created],
      );
    }
    await c.query("SELECT pg_notify('campusgrid','refresh')");
    console.log({ pass, events: events.length });
  });
} finally {
  await db.end();
}
