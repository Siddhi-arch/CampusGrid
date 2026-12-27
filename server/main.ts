import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { setup, db } from "./db.js";
import { cache, tick } from "./services.js";
import { app, identify } from "./app.js";
const prod = process.env.NODE_ENV === "production";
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
server.on("upgrade", async (req, socket, head) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (
      url.pathname !== "/live" ||
      req.headers.origin !==
        (process.env.APP_ORIGIN || "http://" + req.headers.host) ||
      !(await identify(req.headers.cookie, url.searchParams.get("slot") || ""))
    )
      return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      ws.on("error", () => ws.terminate());
      ws.on("message", () => ws.close());
    });
  } catch {
    socket.destroy();
  }
});
const listener = await db.connect();
listener.on("error", () => process.exit(1));
listener.on("notification", () => {
  for (const ws of sockets.clients) if (ws.readyState === 1) ws.send("refresh");
});
await listener.query("LISTEN campusgrid");
const worker = setInterval(
  () => tick().catch((e) => console.error("Worker error", e.code)),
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
