import { db, ensure } from "./db.js";
import nodemailer from "nodemailer";
const smtp =
  process.env.SMTP_URL && process.env.MAIL_FROM
    ? nodemailer.createTransport(process.env.SMTP_URL)
    : null;

type Notice = { recipient: string; body: string };
// Claim in one short statement. Never hold a database lock during SMTP.
export async function deliver(send: (notice: Notice) => Promise<unknown>) {
  const batch = await db.query(`UPDATE booking_outbox SET
    attempts=attempts+1, due=now()+interval '10 minutes'
    WHERE id IN (SELECT id FROM booking_outbox
      WHERE sent IS NULL AND attempts<6 AND due<=now()
      ORDER BY due,id LIMIT 10 FOR UPDATE SKIP LOCKED)
    RETURNING id,recipient,body,attempts`);
  await Promise.all(
    batch.rows.map(async (row) => {
      try {
        await send(row);
      } catch {
        console.warn("Booking email failed", row.id, "attempt", row.attempts);
        return;
      }
      await db.query(
        "UPDATE booking_outbox SET sent=now() WHERE id=$1 AND attempts=$2",
        [row.id, row.attempts],
      );
    }),
  );
}
const memory = new Map<string, number>();
export async function limit(key: string, max: number) {
  const bucket = key + ":" + Math.floor(Date.now() / 60000);
  const count = (memory.get(bucket) || 0) + 1;
  memory.set(bucket, count);
  ensure(count <= max, 429, "Too many requests. Retry next minute.");
}
export async function tick() {
  for (const key of memory.keys())
    if (!key.endsWith(":" + Math.floor(Date.now() / 60000))) memory.delete(key);
  await db.query(
    "DELETE FROM booking_outbox WHERE sent < now()-interval '7 days'",
  );
  await db.query("DELETE FROM sessions WHERE expires<=now()");
  await db.query("DELETE FROM access_links WHERE expires<=now()");
  await db.query(
    "UPDATE bookings SET status='expired' WHERE status IN ('waiting','pending') AND starts<=now()",
  );
  if (smtp)
    await deliver(({ recipient, body }) =>
      smtp.sendMail({
        from: process.env.MAIL_FROM,
        to: recipient,
        subject: "CampusGrid reservation",
        text: body,
      }),
    );
}
