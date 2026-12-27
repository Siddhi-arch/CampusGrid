import express from "express";
import helmet from "helmet";
import { z } from "zod";
import {
  db,
  transaction,
  Failure,
  ensure,
  credentials,
  registration,
  hash,
  verify,
  token,
  digest,
  audit,
} from "./db.js";
import {
  id,
  interval,
  request,
  reserve,
  cancel,
  issue,
  checkin,
  lock,
  type User,
} from "./booking.js";
import { cache, limit } from "./services.js";
export const app = express();
const production = process.env.NODE_ENV === "production";
if (process.env.PROXY_HOPS)
  app.set("trust proxy", Number(process.env.PROXY_HOPS));
app.use(
  helmet({
    strictTransportSecurity: production ? undefined : false,
    contentSecurityPolicy: {
      directives: { "upgrade-insecure-requests": production ? [] : null },
    },
  }),
);
const api = express.Router();
app.use("/api", api);
api.get("/health", async (_, r) => {
  await db.query("SELECT 1");
  await cache?.ping();
  r.json({ ok: true });
});
api.use(
  async (q, r, next) => {
    r.set("Cache-Control", "no-store");
    await limit("api:" + q.ip, 300);
    if (q.method !== "GET") {
      ensure(
        q.is("application/json") &&
          (!q.headers.origin ||
            q.headers.origin ===
              (process.env.APP_ORIGIN || "http://" + q.headers.host)),
        403,
        "Invalid origin or content type",
      );
    }
    next();
  },
  express.json({ limit: "12kb" }),
);
const cookie = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: production,
  path: "/",
};
api.post(["/register", "/login"], async (q, r) => {
  await limit("auth:" + q.ip, 15);
  const v = credentials.parse(q.body);
  const session = token();
  let user;
  if (q.path === "/register") {
    const { name } = registration.parse(q.body);
    const password = await hash(v.password);
    user = await transaction(async (c) => {
      const u = (
        await c.query(
          "INSERT INTO users(name,email,password) VALUES($1,$2,$3) RETURNING id,name,email,role",
          [name, v.email, password],
        )
      ).rows[0];
      await audit(c, u.id, "register", {});
      return u;
    });
  } else {
    const row = (
      await db.query("SELECT * FROM users WHERE email=$1", [v.email])
    ).rows[0];
    const valid = await verify(
      v.password,
      row?.password || "0".repeat(64) + "." + "0".repeat(128),
    );
    ensure(valid && row, 401, "Invalid credentials");
    const { id, email, name, role } = row;
    user = { id, email, name, role };
  }
  await db.query("INSERT INTO sessions(token,uid) VALUES($1,$2)", [
    digest(session),
    user.id,
  ]);
  r.cookie("cg", session, { ...cookie, maxAge: 604800000 }).json(user);
});
export async function identify(header = "") {
  const value = header.match(/(?:^|;\s*)cg=([a-f0-9]{64})/)?.[1];
  if (!value) return;
  const key = digest(value);
  const user: User = (
    await db.query(
      "SELECT id,name,email,role FROM users JOIN sessions ON uid=id WHERE token=$1 AND expires>now()",
      [key],
    )
  ).rows[0];
  if (user) return { user, key };
}
api.use(async (q, r, next) => {
  const session = await identify(q.headers.cookie);
  ensure(session, 401, "Please sign in");
  Object.assign(r.locals, session);
  next();
});
const admin = (u: User) =>
  ensure(u.role === "admin", 403, "Administrator access required");
api.get("/me", (_, r) => r.json(r.locals.user));
api.post("/logout", async (_, r) => {
  await db.query("DELETE FROM sessions WHERE token=$1", [r.locals.key]);
  r.clearCookie("cg", cookie).json({ ok: true });
});
const resource = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.enum([
    "Laboratory",
    "Equipment",
    "Sports",
    "Seminar hall",
    "Meeting room",
    "Other",
  ]),
  location: z.string().trim().min(2).max(100),
  capacity: id.max(100000),
  active: z.boolean(),
});
api.get("/resources", async (q, r) => {
  const { page, search, category, all } = z
    .object({
      page: id.max(100000).default(1),
      search: z.string().max(100).default(""),
      category: z.string().max(40).default(""),
      all: z.enum(["yes", "no"]).default("no"),
    })
    .parse(q.query);
  if (all === "yes") admin(r.locals.user);
  const key =
    "catalog:" +
    ((await cache?.get("catalogVersion")) || 0) +
    ":" +
    digest(JSON.stringify([page, search, category, all]));
  let result = await cache?.get(key);
  if (!result) {
    const data = await db.query(
      `SELECT *,count(*) OVER() total FROM resources WHERE (active OR $1) AND ($2='' OR category=$2) AND strpos(lower(name||' '||location),lower($3))>0 ORDER BY id LIMIT 6 OFFSET $4`,
      [all === "yes", category, search, (page - 1) * 6],
    );
    result = JSON.stringify(data.rows);
    await cache?.set(key, result, { EX: 30 });
  }
  const items = JSON.parse(result);
  const busy = await db.query(
    `SELECT rid,starts,ends FROM bookings WHERE rid=ANY($1::int[]) AND status='confirmed' AND starts<=now() AND ends>now()`,
    [items.map((x: any) => x.id)],
  );
  r.json(
    items.map((x: any) => ({
      ...x,
      busy: busy.rows.find((b) => b.rid === x.id)?.ends,
    })),
  );
});
api.post(["/resources", "/resources/:id"], async (q, r) => {
  const actor = r.locals.user;
  admin(actor);
  const v = resource.parse(q.body);
  const rid = q.params.id ? id.parse(q.params.id) : null;
  const data = await transaction(async (c) => {
    const values = [v.name, v.category, v.location, v.capacity, v.active];
    if (rid) {
      await lock(c, rid);
      if (!v.active)
        ensure(
          !(
            await c.query(
              "SELECT 1 FROM bookings WHERE rid=$1 AND ends>now() AND status IN ('waiting','confirmed')",
              [rid],
            )
          ).rowCount,
          409,
          "Cancel upcoming reservations first",
        );
    }
    const row = (
      await c.query(
        rid
          ? "UPDATE resources SET name=$1,category=$2,location=$3,capacity=$4,active=$5 WHERE id=$6 RETURNING *"
          : "INSERT INTO resources(name,category,location,capacity,active) VALUES($1,$2,$3,$4,$5) RETURNING *",
        rid ? [...values, rid] : values,
      )
    ).rows[0];
    await audit(c, actor.id, "resource", row);
    return row;
  });
  if (cache)
    await cache
      .incr("catalogVersion")
      .catch(() => console.warn("Catalog invalidation delayed"));
  r.json(data);
});
api.get("/availability", async (q, r) => {
  const rid = id.parse(q.query.rid);
  const { starts, ends } = interval.parse(q.query);
  r.json(
    (
      await db.query(
        "SELECT starts,ends FROM bookings WHERE rid=$1 AND starts<$3 AND ends>$2 AND status='confirmed' ORDER BY starts",
        [rid, starts, ends],
      )
    ).rows,
  );
});
api.get("/bookings", async (q, r) => {
  const all = q.query.all === "yes";
  if (all) admin(r.locals.user);
  r.json(
    (
      await db.query(
        `SELECT b.id,b.rid,b.starts,b.ends,b.status,b.checked,r.name,r.location,u.email FROM bookings b JOIN resources r ON r.id=rid JOIN users u ON u.id=uid WHERE uid=$1 OR $2 ORDER BY (ends>now() AND status IN ('confirmed','waiting')) DESC,abs(extract(epoch FROM starts-now())) LIMIT 500`,
        [r.locals.user.id, all],
      )
    ).rows,
  );
});
api.post("/bookings", async (q, r) =>
  r.status(201).json(await reserve(r.locals.user.id, request.parse(q.body))),
);
api.post("/bookings/:id/cancel", async (q, r) =>
  r.json(await cancel(r.locals.user, id.parse(q.params.id))),
);
api.post("/bookings/:id/pass", async (q, r) =>
  r.json(await issue(r.locals.user.id, id.parse(q.params.id))),
);
api.post("/check-in", async (q, r) => {
  ensure(r.locals.user.role !== "student", 403, "Staff only");
  r.json(
    await checkin(r.locals.user.id, z.string().length(64).parse(q.body.secret)),
  );
});
api.get("/analytics", async (_, r) => {
  admin(r.locals.user);
  r.json(
    (
      await db.query(`SELECT r.name,count(b.id)::int bookings,count(checked)::int visits,
 round(coalesce(sum(extract(epoch FROM least(ends,now())-greatest(starts,now()-interval '720 hours')))/3600,0),2)::float hours
 FROM resources r LEFT JOIN bookings b ON rid=r.id AND status='confirmed' AND starts<now() AND ends>now()-interval '720 hours' GROUP BY r.id ORDER BY hours DESC`)
    ).rows,
  );
});
api.get("/audit", async (_, r) => {
  admin(r.locals.user);
  r.json(
    (
      await db.query(
        "SELECT a.*,u.email FROM audit a LEFT JOIN users u ON u.id=actor ORDER BY a.id DESC LIMIT 100",
      )
    ).rows,
  );
});
api.use(() => {
  throw new Failure(404, "Unknown endpoint");
});
app.use(express.static("dist"));
app.use(((e, q, r, next) => {
  if (e instanceof z.ZodError)
    return r
      .status(400)
      .json({ error: e.issues[0].path.join(".") + " " + e.issues[0].message });
  if (e instanceof Failure)
    return r.status(e.status).json({ error: e.message });
  if (["23505", "23P01"].includes(e.code))
    return r
      .status(409)
      .json({ error: "Duplicate record or conflicting reservation" });
  if (e.status === 400 || e.status === 413)
    return r.status(e.status).json({ error: "Invalid request body" });
  console.error(e.code || e.name);
  r.status(500).json({ error: "Service error" });
}) as express.ErrorRequestHandler);
