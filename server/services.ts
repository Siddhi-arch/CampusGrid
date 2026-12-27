import { createClient } from "redis";
import nodemailer from "nodemailer";
import { db, ensure } from "./db.js";
const memory = new Map<string, number>();
export const cache = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
  : undefined;
cache?.on("error", (e) => console.error(e.message));
export async function limit(key: string, max: number) {
  const bucket = key + ":" + Math.floor(Date.now() / 60000);
  let count: number;
  if (cache) {
    count = Number(
      await cache.eval(
        "local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],65) end; return n",
        { keys: [bucket] },
      ),
    );
  } else {
    count = (memory.get(bucket) || 0) + 1;
    memory.set(bucket, count);
  }
  ensure(count <= max, 429, "Too many requests. Retry next minute.");
}
const smtp = process.env.SMTP_URL
  ? nodemailer.createTransport(process.env.SMTP_URL)
  : null;
export async function tick() {
  for (const key of memory.keys())
    if (!key.endsWith(":" + Math.floor(Date.now() / 60000))) memory.delete(key);
  await db.query("DELETE FROM sessions WHERE expires<=now()");
  await db.query("DELETE FROM access_links WHERE expires<=now()");
  await db.query(
    "UPDATE bookings SET status='expired' WHERE status IN ('waiting','pending') AND starts<=now()",
  );
  if (!smtp) return;
  const mail =
    await db.query(`UPDATE mail SET due=now()+interval '10 minutes', attempts=attempts+1 WHERE id IN
 (SELECT id FROM mail WHERE sent IS NULL AND attempts<6 AND due<=now() ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED) RETURNING *`);
  await Promise.all(
    mail.rows.map(async (m) => {
      await smtp.sendMail({
        to: m.recipient,
        from: process.env.MAIL_FROM,
        subject: "CampusGrid reservation",
        text: m.body,
      });
      await db.query("UPDATE mail SET sent=now() WHERE id=$1", [m.id]);
    }),
  );
}
