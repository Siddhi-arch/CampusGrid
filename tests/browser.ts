import { chromium } from "playwright";
import assert from "node:assert/strict";
import { testDatabase } from "./support.js";
import { SMTPServer } from "smtp-server";
const stop = await testDatabase();
const messages: string[] = [];
const smtp = new SMTPServer({
  disabledCommands: ["AUTH", "STARTTLS"],
  onData(stream, _, done) {
    let body = "";
    stream.on("data", (d) => (body += d));
    stream.on("end", () => {
      messages.push(body);
      done();
    });
  },
});
smtp.listen(25256, "127.0.0.1");
Object.assign(process.env, {
  PORT: "3037",
  HOST: "127.0.0.1",
  APP_ORIGIN: "http://127.0.0.1:3037",
  SEED: "true",
  SMTP_URL: "smtp://127.0.0.1:25256",
  MAIL_FROM: "campus@example.org",
});
const { shutdown } = await import("../server/main.js");
const { db } = await import("../server/db.js");
try {
  await db.query(
    "TRUNCATE booking_outbox,resources,users,bookings,audit,sessions,access_links RESTART IDENTITY",
  );
  await (await import("../server/db.js")).setup(true);
  const browser = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    let notifications = 0;
    page.on("websocket", (ws) => ws.on("framereceived", () => notifications++));
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.goto(process.env.APP_ORIGIN!);
    await page.getByText("New here?", { exact: false }).click();
    await page.getByLabel("Full name").fill("Sky Morgan");
    await page.getByLabel("Email address").fill("sky@example.org");
    await page.getByLabel("Password").fill("campus integration test");
    await page.getByText("Create account", { exact: true }).last().click();
    await page.getByText("Live updates").waitFor();
    await page.getByText("Robotics Lab").click();
    await page
      .locator("input[type=date]")
      .fill(new Date(Date.now() + 172800000).toISOString().slice(0, 10));
    await page.locator("input[type=time]").fill("13:00");
    await page.getByText("Confirm booking").click();
    await page.getByText("Reservation confirmed").waitFor();
    await page.getByText("My bookings").first().click();
    await page.getByText("Cancel", { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    page.on("dialog", (d) => d.accept());
    await page.getByText("Cancel", { exact: true }).click();
    await page.getByText(/#\d+ · cancelled/).waitFor();
    await page.getByText("Explore").click();
    await page.getByText("Robotics Lab").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1280, height: 900 });
    const starts = Date.now() + 300000;
    const created = await page.request.post(
      process.env.APP_ORIGIN + "/api/bookings",
      {
        headers: {
          "X-Account": await page.evaluate(() =>
            sessionStorage.getItem("account")!,
          ),
        },
        data: {
          rid: 1,
          starts: new Date(starts),
          ends: new Date(starts + 3600000),
        },
      },
    );
    assert.equal(created.status(), 201);
    await page.getByText("My bookings").first().click();
    await page.getByText("Get QR pass").click();
    const qr = page.getByAltText("Single-use ticket");
    await qr.waitFor();
    assert.match((await qr.getAttribute("src"))!, /^data:image\/png/);
    await page.keyboard.press("Escape");
    await db.query("UPDATE users SET role='faculty'");
    await page.reload();
    await page.getByText("Check-in", { exact: true }).click();
    await page.getByText("Scan QR code").waitFor();
    assert.equal(await page.getByText("Audit log").count(), 0);
    await db.query("UPDATE users SET role='admin'");
    await page.reload();
    await page.getByText("Resources", { exact: true }).click();
    await page.getByText("Add resource").click();
    await page
      .getByLabel("Name", { exact: true })
      .fill("Test conference suite");
    await page.getByLabel("Location", { exact: true }).fill("Test building");
    await page.getByText("Save resource").click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByLabel("Search").fill("conference suite");
    await page.getByText("Test conference suite").waitFor();
    await page.getByText("Analytics").click();
    await page.getByText("Test conference suite").waitFor();
    await page.getByText("Sign out").click();
    await page.getByText("Welcome back").waitFor();
    await (await import("../server/services.js")).tick();
    assert.ok(
      messages.some((message) =>
        message.includes("Subject: CampusGrid reservation"),
      ),
    );
    assert.equal(
      (await db.query("SELECT id FROM booking_outbox WHERE sent IS NULL"))
        .rowCount,
      0,
    );
    console.log("Booking notification reached local SMTP");
    assert.ok(notifications >= 2);

    // One browser context deliberately shares the cookie jar across all three tabs.
    await db.query("UPDATE users SET role='student'");
    await db.query(
      "INSERT INTO users(name,email,password,role) SELECT 'Faculty','faculty@example.org',password,'faculty' FROM users WHERE id=1",
    );
    await db.query(
      "INSERT INTO users(name,email,password,role) SELECT 'Admin','admin@example.org',password,'admin' FROM users WHERE id=1",
    );
    async function signIn(p: typeof page, email: string) {
      p.setDefaultTimeout(7000);
      await p.getByLabel("Email address").fill(email + "@example.org");
      await p.getByLabel("Password").fill("campus integration test");
      await p.getByRole("button", { name: "Sign in", exact: true }).click();
      await p.getByText("Live updates").waitFor();
    }
    await signIn(page, "sky");
    async function add(email: string) {
      await page.getByLabel("Switch accounts").click();
      const next = page.context().waitForEvent("page", { timeout: 7000 });
      await page.getByText("Add account in new tab").click();
      const p = await next;
      await page.keyboard.press("Escape");
      await signIn(p, email);
      return p;
    }
    const faculty = await add("faculty");
    const admin = await add("admin");
    for (const p of [page, faculty, admin]) await p.reload();
    await page.getByText("Hello, Sky").waitFor();
    await faculty.getByText("Hello, Faculty").waitFor();
    await admin.getByText("Hello, Admin").waitFor();
    await admin.getByText("Supervision", { exact: true }).click();
    const lab = admin.locator("form").filter({ hasText: "Networks Lab" });
    await lab.getByRole("combobox").selectOption("2");
    await lab.getByLabel("Require approval").check();
    await lab.getByText("Save").click();
    await admin.getByText("Changes saved").waitFor();
    // Drive the actual ZXing decoder with the rendered pass through a virtual video stream.
    await db.query("UPDATE resources SET supervisor=2 WHERE id=1");
    await page.reload();
    await page.getByText("My bookings").first().click();
    await page.getByText("Get QR pass").first().click();
    await qr.waitFor();
    const source = await qr.getAttribute("src");
    await page.keyboard.press("Escape");
    await faculty.bringToFront();
    await faculty.evaluate(`(async(src)=>{
      const img=new Image()
      img.src=src
      await img.decode()
      const canvas=document.createElement("canvas")
      canvas.width=640;canvas.height=480
      const ctx=canvas.getContext('2d')
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
        const stream=canvas.captureStream(12)
        const timer=setInterval(()=>{if(!stream.active)clearInterval(timer);else {ctx.fillStyle="white";ctx.fillRect(0,0,640,480);ctx.imageSmoothingEnabled=false;ctx.drawImage(img,120,40,400,400)}},80)
        return stream
      }})
    })(${JSON.stringify(source)})`);
    await faculty.getByText("Check-in", { exact: true }).click();
    await faculty.getByText("Scan QR code").click();
    const outcome = faculty.locator("section.panel [role=status]");
    await outcome.filter({ hasText: /./ }).waitFor({ timeout: 15000 });
    assert.match(await outcome.innerText(), /Checked in · Booking/);
    console.log(
      "ZXing camera pipeline decoded the student pass and checked in with a synthetic video stream",
    );
    await page.reload();
    await page.getByText("Networks Lab").click();
    await page
      .locator("input[type=date]")
      .fill(new Date(Date.now() + 259200000).toISOString().slice(0, 10));
    await page.locator("input[type=time]").fill("10:00");
    await page.getByText("Request approval", { exact: true }).click();
    await page.getByText(/sent for approval/).waitFor();
    await faculty.getByText("Supervision", { exact: true }).click();
    await faculty.getByRole("button", { name: "Approve", exact: true }).click();
    await faculty.getByText("Request confirmed").waitFor();
    await page.getByLabel("Switch accounts").click();
    await page.getByText("faculty@example.org", { exact: true }).click();
    await page.getByText("Hello, Faculty").waitFor();
    await page.getByLabel("Switch accounts").click();
    await page.getByText("sky@example.org", { exact: true }).click();
    await page.getByText("Hello, Sky").waitFor();
    await admin.getByText("People", { exact: true }).click();
    const sky = admin.locator("form").filter({ hasText: "sky@example.org" });
    await sky.getByRole("combobox").waitFor();
    assert.equal(await sky.getByRole("combobox").inputValue(), "student");
    await admin.getByText("Audit log", { exact: true }).click();
    const event = admin
      .locator(".event")
      .filter({ hasText: "Networks Lab" })
      .filter({ hasText: "Confirmed" });
    await event.getByText("faculty@example.org", { exact: true }).waitFor();
    assert.match(await event.innerText(), /Booking #\d+/);
    assert.ok(await event.locator("time").getAttribute("datetime"));
    assert.equal(await admin.locator(".activity code").count(), 0);
    await admin.getByLabel("Search audit log").fill("Pending approval");
    await admin
      .locator(".event")
      .filter({ hasText: "Networks Lab" })
      .getByText("sky@example.org", { exact: true })
      .waitFor();
    await admin.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await admin.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await admin.setViewportSize({ width: 1280, height: 900 });
    console.log(
      "Audit activity, actor, booking number, timestamp, historical status, search and mobile width passed",
    );
    await admin.getByText("Sign out").click();
    await admin.getByText("Welcome back").waitFor();
    await page.reload();
    await faculty.reload();
    await page.getByText("Hello, Sky").waitFor();
    await faculty.getByText("Hello, Faculty").waitFor();
    console.log(
      "Three concurrent tabs, account switching, isolated logout, assignment and lab approval passed",
    );
    process.env.VERIFY_EMAIL = "true";
    const recovery = await browser.newContext();
    const post = (path: string, data: object) =>
      recovery.request.post(process.env.APP_ORIGIN + "/api/" + path, { data });
    const creds = {
      email: "mail@example.org",
      password: "initial test password",
    };
    const link = async (kind: string) => {
      for (let attempt = 0; attempt < 60; attempt++) {
        const code = messages
          .join("\n")
          .replace(/=\r?\n/g, "")
          .replaceAll("=3D", "=")
          .match(new RegExp("#" + kind + "=([a-f0-9]{64})"))?.[1];
        if (code) return code;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw Error("No " + kind + " email");
    };
    assert.equal(
      (await post("register", { ...creds, name: "Mail Tester" })).status(),
      202,
    );
    assert.equal((await post("login", creds)).status(), 403);
    const verify = await link("verify");
    assert.equal(
      (
        await post("access/complete", { kind: "verify", code: verify })
      ).status(),
      200,
    );
    assert.equal((await post("login", creds)).status(), 200);
    await db.query(
      "INSERT INTO access_links(uid,kind,digest,expires) SELECT id,'reset',$1,now()-interval '1 second' FROM users WHERE email=$2",
      [(await import("../server/db.js")).digest("a".repeat(64)), creds.email],
    );
    assert.equal(
      (
        await post("access/complete", {
          kind: "reset",
          code: "a".repeat(64),
          password: creds.password,
        })
      ).status(),
      400,
    );
    assert.equal(
      (
        await post("access/request", { kind: "reset", email: creds.email })
      ).status(),
      200,
    );
    const reset = await link("reset");
    const password = "second test password";
    const form = await recovery.newPage();
    await form.goto(process.env.APP_ORIGIN + "/#reset=" + reset);
    await form.getByLabel("New password").fill(password);
    await form.getByRole("button", { name: "Reset password" }).click();
    await form.getByText(/Success. Sign in/).waitFor();
    assert.equal(
      (await recovery.request.get(process.env.APP_ORIGIN + "/api/me")).status(),
      401,
    );
    assert.equal(
      (
        await post("access/complete", { kind: "reset", code: reset, password })
      ).status(),
      400,
    );
    assert.equal((await post("login", creds)).status(), 401);
    assert.equal((await post("login", { ...creds, password })).status(), 200);
    await recovery.close();
    console.log(
      "Email verification, reset form, revocation and link replay checks passed",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Browser, mobile width, WebSocket refresh, registration, booking, QR display, staff views, resource creation, analytics, cancellation, logout and account email checks passed",
    );
  } finally {
    await browser.close();
  }
} finally {
  smtp.close();
  await shutdown();
  await stop();
}
