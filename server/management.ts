import { Router } from "express";
import { z } from "zod";
import { db, ensure, audit, transaction } from "./db.js";
import { id, decide, lock, type User } from "./booking.js";
export const management = Router();
management.post("/faculty-request", async (_, r) => {
  const actor: User = r.locals.user;
  await transaction(async (c) => {
    ensure(
      (
        await c.query(
          "UPDATE users SET requested=true WHERE id=$1 AND role='student' AND NOT requested",
          [actor.id],
        )
      ).rowCount,
      409,
      "Request already submitted or unavailable",
    );
    await audit(c, actor.id, "faculty request", {});
  });
  r.json({ ok: true });
});
management.get("/supervision", async (_, r) => {
  const u: User = r.locals.user;
  ensure(u.role !== "student", 403, "Staff only");
  const args = [u.id, u.role === "admin"];
  const resources = (
    await db.query(
      "SELECT id,name,category,restricted,supervisor FROM resources WHERE active AND (supervisor=$1 OR $2) ORDER BY name",
      args,
    )
  ).rows;
  const requests = (
    await db.query(
      `SELECT b.id,b.uid,b.starts,b.ends,b.purpose,r.name,u.email FROM bookings b JOIN resources r ON r.id=b.rid JOIN users u ON u.id=b.uid WHERE (r.supervisor=$1 OR $2) AND b.status='pending' AND b.starts>now() ORDER BY b.id`,
      args,
    )
  ).rows;
  r.json({ resources, requests });
});
management.post("/bookings/:id/decision", async (q, r) =>
  r.json(
    await decide(
      r.locals.user,
      id.parse(q.params.id),
      z.boolean().parse(q.body.approve),
    ),
  ),
);
management.use("/users", (_, r, next) => {
  ensure(r.locals.user.role === "admin", 403, "Administrator only");
  next();
});
management.get("/users", async (_, r) =>
  r.json(
    (
      await db.query(
        "SELECT id,name,email,role,active,requested FROM users ORDER BY requested DESC,name",
      )
    ).rows,
  ),
);
management.post("/users/:id", async (q, r) => {
  const uid = id.parse(q.params.id),
    actor = r.locals.user.id;
  ensure(uid !== actor, 403, "You cannot change your own access");
  const { role, active } = z
    .object({
      role: z.enum(["student", "faculty", "admin"]),
      active: z.boolean(),
    })
    .parse(q.body);
  await transaction(async (c) => {
    const before = (
      await c.query(
        "SELECT id,role,active,requested FROM users WHERE id=ANY($1::int[]) ORDER BY id FOR UPDATE",
        [[uid, actor]],
      )
    ).rows;
    ensure(
      before.some((x) => x.id === actor && x.active && x.role === "admin"),
      403,
      "Administrator only",
    );
    const prev = before.find((x) => x.id === uid);
    ensure(prev);
    if (role !== "faculty" || !active)
      await c.query(
        "UPDATE resources SET supervisor=NULL WHERE supervisor=$1",
        [uid],
      );
    await c.query(
      "UPDATE users SET role=$2,active=$3,requested=false WHERE id=$1",
      [uid, role, active],
    );
    if (role !== prev.role || active !== prev.active)
      await c.query("DELETE FROM sessions WHERE uid=$1", [uid]);
    await audit(c, actor, "user access", { before: prev, role, active });
  });
  r.json({ ok: true });
});
management.post("/supervision/:id", async (q, r) => {
  const actor: User = r.locals.user;
  ensure(actor.role === "admin", 403, "Administrator only");
  const rid = id.parse(q.params.id);
  const v = z
    .object({ supervisor: id.nullable(), restricted: z.boolean() })
    .parse(q.body);
  await transaction(async (c) => {
    if (v.supervisor)
      ensure(
        (
          await c.query(
            "SELECT id FROM users WHERE id=$1 AND active AND role='faculty' FOR SHARE",
            [v.supervisor],
          )
        ).rowCount,
        400,
        "Select active faculty",
      );
    const resource = await lock(c, rid);
    ensure(
      !v.restricted || resource.category === "Laboratory",
      400,
      "Only laboratories can require approval",
    );
    await c.query(
      "UPDATE resources SET supervisor=$2,restricted=$3 WHERE id=$1",
      [rid, v.supervisor, v.restricted],
    );
    await audit(c, actor.id, "supervision", { rid, ...v });
  });
  r.json({ ok: true });
});
