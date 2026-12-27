import "dotenv/config";
import pg from "pg";
import { readFileSync } from "node:fs";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  connectionTimeoutMillis: 5000,
});
db.on("error", (e) => console.error(e.message));
export async function setup(seed = false) {
  if (!process.env.DATABASE_URL)
    throw Error("Set DATABASE_URL or use npm run local");
  await db.query(readFileSync("server/schema.sql", "utf8"));
  if (seed && !(await db.query("SELECT 1 FROM resources LIMIT 1")).rowCount)
    await db.query(readFileSync("server/seed.sql", "utf8"));
}
export type Client = pg.PoolClient;
export async function transaction<T>(fn: (c: Client) => Promise<T>) {
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const value = await fn(c);
    await c.query("COMMIT");
    return value;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function ensure(
  value: unknown,
  status = 404,
  message = "Record unavailable",
): asserts value {
  if (!value) throw new Failure(status, message);
}
export const token = () => randomBytes(32).toString("hex");
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
const derive = promisify(scrypt);
export async function hash(password: string, salt = token()) {
  const key = (await derive(password, salt, 64)) as Buffer;
  return salt + "." + key.toString("hex");
}
export async function verify(password: string, stored: string) {
  const actual = await hash(password, stored.split(".")[0]);
  return timingSafeEqual(Buffer.from(actual), Buffer.from(stored));
}
export const credentials = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
});
export const registration = credentials.extend({
  name: z.string().trim().min(2).max(80),
});
export async function audit(
  c: Client,
  actor: number,
  action: string,
  detail: object,
) {
  await c.query("INSERT INTO audit(actor,action,detail) VALUES($1,$2,$3)", [
    actor,
    action,
    detail,
  ]);
  await c.query("SELECT pg_notify('campusgrid','refresh')");
}
