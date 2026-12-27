import { Router } from "express";
import nodemailer from "nodemailer";
import { z } from "zod";
import {
  db,
  transaction,
  ensure,
  credentials,
  token,
  digest,
  hash,
  audit,
} from "./db.js";
import { limit } from "./services.js";

export const access = Router();
export function verificationRequired() {
  return (
    process.env.NODE_ENV === "production" || process.env.VERIFY_EMAIL === "true"
  );
}
const purpose = z.enum(["verify", "reset"]);
const code = z.string().regex(/^[a-f0-9]{64}$/);
export async function sendAccess(email: string, kind: z.infer<typeof purpose>) {
  const origin = process.env.APP_ORIGIN;
  ensure(
    origin && process.env.SMTP_URL && process.env.MAIL_FROM,
    503,
    "Email delivery is not configured on this server.",
  );
  const secret = token();
  const result = await db.query(
    `INSERT INTO access_links(uid,kind,digest)
 SELECT id,$2,$3 FROM users WHERE email=$1 AND active AND ($2='reset' OR NOT verified)
 ON CONFLICT(uid,kind) DO UPDATE SET digest=excluded.digest,expires=now()+interval '20 minutes'
 RETURNING uid`,
    [email, kind, digest(secret)],
  );
  if (!result.rowCount) return;
  const subject =
    kind === "reset" ? "Reset your password" : "Verify your email";
  try {
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject: "CampusGrid · " + subject,
      textEncoding: "quoted-printable",
      text:
        subject +
        " within 20 minutes. Use only the latest link.\n" +
        origin +
        "/#" +
        kind +
        "=" +
        secret +
        "\nIgnore this message if you did not request it.",
    });
  } catch {
    console.error("Account mail failed. Check SMTP settings.");
  }
}
access.post("/access/request", async (q, r) => {
  await limit("access:" + q.ip, 6);
  const { email, kind } = z
    .object({ email: credentials.shape.email, kind: purpose })
    .parse(q.body);
  ensure(
    process.env.SMTP_URL && process.env.MAIL_FROM && process.env.APP_ORIGIN,
    503,
    "Email delivery is not configured on this server.",
  );
  await limit("access-email:" + digest(email), 3);
  void sendAccess(email, kind).catch(() =>
    console.error("Unable to issue account link"),
  );
  r.json({ ok: true });
});
access.post("/access/complete", async (q, r) => {
  await limit("complete:" + q.ip, 15);
  const v = z.object({ kind: purpose, code }).parse(q.body);
  const password =
    v.kind === "reset"
      ? await hash(credentials.shape.password.parse(q.body.password))
      : null;
  await transaction(async (c) => {
    const row = (
      await c.query(
        `SELECT u.id FROM users u JOIN access_links a ON a.uid=u.id
 WHERE a.digest=$1 AND a.kind=$2 AND u.active AND a.expires>clock_timestamp() FOR UPDATE OF u`,
        [digest(v.code), v.kind],
      )
    ).rows[0];
    ensure(row, 400, "Link expired or already used. Request a new link.");
    ensure(
      (
        await c.query(
          "DELETE FROM access_links WHERE digest=$1 AND expires>clock_timestamp()",
          [digest(v.code)],
        )
      ).rowCount,
      400,
      "Invalid or expired link",
    );
    await c.query(
      "UPDATE users SET verified=true,password=coalesce($2,password) WHERE id=$1",
      [row.id, password],
    );
    if (password) {
      await c.query("DELETE FROM sessions WHERE uid=$1", [row.id]);
      await c.query("DELETE FROM access_links WHERE uid=$1", [row.id]);
      await c.query(
        "UPDATE bookings SET ticket=NULL,deadline=NULL WHERE uid=$1 AND ticket IS NOT NULL",
        [row.id],
      );
    }
    await audit(c, row.id, password ? "password reset" : "email verified", {});
  });
  r.json({ ok: true });
});
