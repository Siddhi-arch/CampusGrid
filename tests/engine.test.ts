import test from "node:test";
import assert from "node:assert/strict";
import { fixture, slot } from "./support.js";
test("interval validation", async () => {
  const { interval } = await import("../server/validation.js");
  assert.equal(
    interval.safeParse({ ...slot(), ends: new Date().toISOString() }).success,
    false,
  );
  assert.equal(interval.safeParse(slot()).success, true);
});
test("PostgreSQL HTTP suite", async (t) => {
  const { db, api, signup, close } = await fixture();
  t.after(close);
  const a = await signup(1),
    b = await signup(2),
    staff = await signup(3);
  await db.query("UPDATE users SET role='faculty' WHERE id=3");
  await t.test("session, validation and roles", async () => {
    assert.equal((await api("resources")).status, 401);
    assert.equal(
      (await (await api("me", undefined, a)).json()).role,
      "student",
    );
    assert.equal((await api("audit", undefined, staff)).status, 403);
    assert.equal((await api("bookings", {}, a)).status, 400);
    assert.equal(
      (
        await api("login", {
          email: "1@example.org",
          password: "incorrect password",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await api("login", {
          email: "1@example.org",
          password: "correct horse battery",
        })
      ).status,
      200,
    );
    assert.equal(
      (await (await api("resources?page=2", undefined, a)).json()).length,
      3,
    );
  });
  const v = slot(5);
  let winner: any;
  await t.test("32 simultaneous requests yield one winner", async () => {
    const results = await Promise.all(
      Array.from({ length: 32 }, () => api("bookings", v, a)),
    );
    assert.equal(results.filter((x) => x.status === 409).length, 31);
    winner = await results.find((x) => x.status === 201)!.json();
  });
  await t.test(
    "one notice, deferred retry and concurrent delivery",
    async () => {
      const { deliver } = await import("../server/services.js");
      const notices = await db.query("SELECT * FROM booking_outbox");
      assert.equal(notices.rowCount, 1);
      assert.equal(notices.rows[0].recipient, "1@example.org");
      assert.ok(notices.rows[0].body.includes("#" + winner.id + " "));
      await deliver(async () => {
        throw Error("SMTP offline");
      });
      const sent: string[] = [];
      const send = async ({ body }: { body: string }) => sent.push(body);
      await deliver(send);
      assert.equal(sent.length, 0);
      await db.query("UPDATE booking_outbox SET due=now()");
      await Promise.all([deliver(send), deliver(send)]);
      await deliver(send);
      assert.deepEqual(sent, [notices.rows[0].body]);
      assert.equal(
        (
          await db.query(
            "SELECT attempts FROM booking_outbox WHERE sent IS NOT NULL",
          )
        ).rows[0].attempts,
        2,
      );
    },
  );
  await t.test(
    "database rejects direct overlap and permits adjacency",
    async () => {
      const sql =
        "INSERT INTO bookings(uid,rid,starts,ends,status) VALUES(1,1,$1,$2,'confirmed')";
      await assert.rejects(db.query(sql, [v.starts, v.ends]), {
        code: "23P01",
      });
      await db.query(sql, [v.ends, slot(70).ends]);
    },
  );
  await t.test("ownership, FIFO promotion, duplicate queue guard", async () => {
    const path = "bookings/" + winner.id + "/cancel";
    assert.equal((await api(path, {}, b)).status, 409);
    for (const [cookie, status] of [
      [b, 201],
      [staff, 201],
      [b, 409],
    ] as const)
      assert.equal(
        (await api("bookings", { ...v, wait: true }, cookie)).status,
        status,
      );
    assert.equal((await api(path, {}, a)).status, 200);
    const rows = (
      await db.query(
        "SELECT status FROM bookings WHERE uid IN (2,3) ORDER BY id",
      )
    ).rows;
    assert.deepEqual(
      rows.map((r) => r.status),
      ["confirmed", "waiting"],
    );
  });
  await t.test("pass rotation and atomic replay rejection", async () => {
    const path =
      "bookings/" +
      (await db.query("SELECT id FROM bookings WHERE uid=2")).rows[0].id +
      "/pass";
    await db.query("UPDATE resources SET supervisor=3 WHERE id=1");
    const old = await (await api(path, {}, b)).json();
    const pass = await (await api(path, {}, b)).json();
    assert.equal((await api("check-in", pass, a)).status, 403);
    assert.equal((await api("check-in", old, staff)).status, 409);
    const responses = await Promise.all(
      [1, 2].map(() => api("check-in", pass, staff)),
    );
    assert.deepEqual(responses.map((x) => x.status).sort(), [200, 409]);
  });
  await t.test("admin reporting, archive protection and logout", async () => {
    await db.query("UPDATE users SET role='admin' WHERE id=3");
    for (const path of ["analytics", "audit"])
      assert.equal((await api(path, undefined, staff)).status, 200);
    const resource = (await (await api("resources", undefined, a)).json())[0];
    assert.equal(
      (await api("resources/1", { ...resource, active: false }, staff)).status,
      409,
    );
    assert.equal((await api("logout", {}, a)).status, 200);
    assert.equal((await api("me", undefined, a)).status, 401);
  });
  await t.test(
    "a failed audit write rolls back reservation and audit together",
    async () => {
      const before = (await db.query("SELECT * FROM audit")).rowCount;
      await db.query(
        "ALTER TABLE audit ADD CONSTRAINT simulate_failure CHECK(false) NOT VALID",
      );
      try {
        assert.equal((await api("bookings", slot(45, 4), b)).status, 500);
        assert.equal(
          (await db.query("SELECT * FROM bookings WHERE rid=4")).rowCount,
          0,
        );
        assert.equal((await db.query("SELECT * FROM audit")).rowCount, before);
      } finally {
        await db.query("ALTER TABLE audit DROP CONSTRAINT simulate_failure");
      }
    },
  );
  await t.test("outbox failure rolls back booking and audit", async () => {
    const before = (await db.query("SELECT * FROM audit")).rowCount;
    await db.query(
      "ALTER TABLE booking_outbox ADD CONSTRAINT fail_notice CHECK(false) NOT VALID",
    );
    try {
      assert.equal((await api("bookings", slot(45, 4), b)).status, 500);
      assert.equal(
        (await db.query("SELECT * FROM bookings WHERE rid=4")).rowCount,
        0,
      );
      assert.equal((await db.query("SELECT * FROM audit")).rowCount, before);
    } finally {
      await db.query("ALTER TABLE booking_outbox DROP CONSTRAINT fail_notice");
    }
  });
  await t.test(
    "scoped supervisors, independent reviews and weekly priority conflicts",
    async () => {
      const faculty = await signup(4);
      await db.query("UPDATE users SET role='faculty' WHERE id=4");
      assert.equal((await api("users", undefined, faculty)).status, 403);
      assert.equal(
        (await api("supervision/6", { supervisor: 4, restricted: true }, staff))
          .status,
        200,
      );
      const slot1 = slot(120, 6);
      const studentBooking = await (await api("bookings", slot1, b)).json();
      assert.equal(studentBooking.status, "pending");
      const path = "bookings/" + studentBooking.id + "/decision";
      assert.equal((await api(path, { approve: true }, b)).status, 403);
      assert.equal(
        (await api("bookings", { ...slot1, purpose: "exam" }, b)).status,
        403,
      );
      assert.equal(
        (await api("bookings", { ...slot1, purpose: "exam" }, faculty)).status,
        201,
      );
      assert.equal(
        (await (await api(path, { approve: true }, faculty)).json()).status,
        "waiting",
      );
      assert.equal((await api(path, { approve: false }, faculty)).status, 409);
      const weekly = {
        ...slot(240, 6),
        purpose: "class",
        weeks: 3,
        zone: "Asia/Kolkata",
      };
      const clash = await (
        await api("bookings", slot(240 + 10080, 6), staff)
      ).json();
      assert.equal((await api("bookings", weekly, faculty)).status, 409);
      assert.equal(
        (await db.query("SELECT * FROM bookings WHERE series IS NOT NULL"))
          .rowCount,
        0,
      );
      await api("bookings/" + clash.id + "/cancel", {}, staff);
      assert.equal(
        (await (await api("bookings", weekly, faculty)).json()).count,
        3,
      );
      const own = await (await api("bookings", slot(4, 6), faculty)).json();
      const ticket = await (
        await api("bookings/" + own.id + "/pass", {}, faculty)
      ).json();
      assert.equal((await api("check-in", ticket, faculty)).status, 403);
      assert.equal((await api("check-in", ticket, staff)).status, 200);
      const other = await (await api("bookings", slot(4, 8), b)).json();
      const otherPass = await (
        await api("bookings/" + other.id + "/pass", {}, b)
      ).json();
      assert.equal((await api("check-in", otherPass, faculty)).status, 403);
    },
  );
  await t.test("role changes require admin and revoke sessions", async () => {
    assert.equal((await api("faculty-request", {}, b)).status, 200);
    assert.equal(
      (await api("users/2", { role: "admin", active: true }, b)).status,
      403,
    );
    assert.equal(
      (await api("users/3", { role: "student", active: true }, staff)).status,
      403,
    );
    assert.equal(
      (await api("users/2", { role: "faculty", active: true }, staff)).status,
      200,
    );
    assert.equal((await api("me", undefined, b)).status, 401);
  });
  await t.test("rate limiter rejects over-budget traffic", async () => {
    const { limit } = await import("../server/services.js");
    const key = "test:" + Date.now();
    await limit(key, 1);
    await assert.rejects(limit(key, 1), { status: 429 });
  });
});
