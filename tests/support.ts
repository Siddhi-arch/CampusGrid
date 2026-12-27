import { embedded } from "../scripts/embedded.js";
export async function testDatabase() {
  process.env.SMTP_URL = "";
  process.env.VERIFY_EMAIL = "false";
  process.env.REDIS_URL ??= "";
  process.env.NODE_ENV = "test";
  process.env.APP_ORIGIN = "";
  const stop = process.env.TEST_DATABASE_URL
    ? async () => {}
    : await embedded(true);
  if (process.env.TEST_DATABASE_URL) {
    if (!new URL(process.env.TEST_DATABASE_URL).pathname.endsWith("_test"))
      throw Error("Use a database ending in _test");
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  }
  return stop;
}
export async function fixture() {
  const stop = await testDatabase();
  const { setup, db } = await import("../server/db.js");
  await setup();
  await db.query(
    "TRUNCATE users,resources,bookings,mail,audit,sessions,access_links RESTART IDENTITY",
  );
  await setup(true);
  const { app } = await import("../server/app.js");
  const { cache } = await import("../server/services.js");
  await cache?.connect();
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address() as { port: number };
  async function api(path: string, body?: unknown, cookie = "") {
    return fetch("http://127.0.0.1:" + address.port + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }
  async function signup(i: number) {
    const res = await api("register", {
      name: "Tester " + i,
      email: i + "@example.org",
      password: "correct horse battery",
      role: "admin",
    });
    if (!res.ok) throw Error(await res.text());
    return res.headers.get("set-cookie")!.split(";")[0];
  }
  return {
    db,
    api,
    signup,
    async close() {
      server.close();
      server.closeAllConnections();
      await cache?.quit();
      await db.end();
      await stop();
    },
  };
}
export function slot(offset = 60, rid = 1) {
  const starts = Date.now() + offset * 60000;
  return {
    rid,
    starts: new Date(starts).toISOString(),
    ends: new Date(starts + 3600000).toISOString(),
  };
}
