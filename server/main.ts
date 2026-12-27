import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { setup, db } from "./db.js";
import { cache, tick } from "./services.js";
import { app, identify } from "./app.js";
const prod = process.env.NODE_ENV === "production";
if (
  (prod || process.env.VERIFY_EMAIL === "true") &&
  (!process.env.MAIL_FROM || !process.env.SMTP_URL || !process.env.APP_ORIGIN)
)
  throw Error("Email verification requires MAIL_FROM, SMTP_URL and APP_ORIGIN");
if (
  prod &&
  (!process.env.REDIS_URL || !process.env.APP_ORIGIN?.startsWith("https://"))
)
  throw Error("Production requires Redis and an HTTPS APP_ORIGIN");
await setup(process.env.SEED === "true");
await cache?.connect();
if (!process.env.SMTP_URL)
  console.warn("SMTP disabled. Messages remain queued.");
const server = createServer(app);
const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 });
const sessionKeys = new WeakMap<object, string>();
server.on("upgrade", async (req, socket, head) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (
      url.pathname !== "/live" ||
      req.headers.origin !==
        (process.env.APP_ORIGIN || "http://" + req.headers.host)
    )
      return socket.destroy();
    const session = await identify(
      req.headers.cookie,
      url.searchParams.get("slot") || "",
    );
    if (!session) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      sessionKeys.set(ws, session.key);
      ws.on("error", () => ws.terminate());
      ws.on("message", () => ws.close());
    });
  } catch {
    socket.destroy();
  }
});
const listener = await db.connect();
async function expireSockets() {
  const current = Array.from(sockets.clients);
  if (!current.length) return;
  const active = new Set(
    (
      await db.query(
        "SELECT token FROM sessions JOIN users ON uid=id WHERE token=ANY($1::text[]) AND expires>now() AND active",
        [current.map((ws) => sessionKeys.get(ws))],
      )
    ).rows.map((row) => row.token),
  );
  for (const ws of current)
    if (!active.has(sessionKeys.get(ws))) ws.close(1008, "Session ended");
}
listener.on("error", () => process.exit(1));
listener.on("notification", () => {
  for (const ws of sockets.clients) if (ws.readyState === 1) ws.send("refresh");
});
await listener.query("LISTEN campusgrid");
const worker = setInterval(
  () =>
    Promise.all([tick(), expireSockets()]).catch((e) =>
      console.error("Worker error", e.code),
    ),
  15000,
);
const port = Number(process.env.PORT || 3000);
server.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log("CampusGrid listening on port " + port),
);
export async function shutdown() {
  clearInterval(worker);
  for (const ws of sockets.clients) ws.terminate();
  server.close();
  server.closeAllConnections();
  listener.release(true);
  await cache?.quit();
  await db.end();
}
