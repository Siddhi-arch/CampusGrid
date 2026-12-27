import { chromium } from "playwright";
import ffmpeg from "@ffmpeg-installer/ffmpeg";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { testDatabase } from "../tests/support.ts";
import assert from "node:assert/strict";

if (process.env.TEST_DATABASE_URL)
  throw Error("Run only with embedded test data");
const stop = await testDatabase();
const origin = "http://127.0.0.1:3051";
Object.assign(process.env, {
  PORT: "3051",
  APP_ORIGIN: origin,
  HOST: "127.0.0.1",
  REDIS_URL: "",
  SEED: "true",
});
const { shutdown } = await import("../server/main.ts");
const { db, hash, setup } = await import("../server/db.ts");
const dir = "docs/media";
mkdirSync(dir, { recursive: true });
mkdirSync(".local/film", { recursive: true });
const list = [];
let browser;
try {
  await db.query(
    "TRUNCATE resources,users,bookings,audit,mail,sessions,access_links RESTART IDENTITY",
  );
  await setup(true);
  const password = randomBytes(20).toString("hex");
  for (const [role, name] of [
    ["student", "Asha Rao"],
    ["faculty", "Mira Sen"],
    ["admin", "Campus Admin"],
  ]) {
    await db.query(
      "INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4)",
      [name, role + "@example.org", await hash(password), role],
    );
  }
  await db.query(
    "UPDATE resources SET supervisor=2,restricted=(id=6) WHERE id IN (1,2,4,6)",
  );
  await db.query(`INSERT INTO bookings(uid,rid,starts,ends,status,checked)
 SELECT 1,r.id,now()-d*interval '1 day',now()-d*interval '1 day'+(1+r.id%4)*interval '1 hour','confirmed',case when d%6<>0 then now()-d*interval '1 day' end
 FROM resources r CROSS JOIN generate_series(1,29) d WHERE d%(r.id%4+1)=0`);
  await db.query(
    "INSERT INTO bookings(uid,rid,starts,ends,status) VALUES(2,2,now()-interval '1 hour',now()+interval '45 minutes','confirmed'),(2,4,now()+interval '1 day',now()+interval '1 day 2 hours','confirmed')",
  );
  browser = await chromium.launch({
    channel: process.platform === "win32" ? "msedge" : undefined,
    headless: true,
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "en-IN",
  });
  const caption = await context.newPage();
  await caption.setViewportSize({ width: 1600, height: 1100 });
  await caption.setContent(
    `<style>*{box-sizing:border-box}body{margin:0;background:#101e42;color:white;font:26px "Segoe UI",sans-serif}header{display:flex;align-items:center;justify-content:space-between;height:100px;padding:0 80px}b{color:#66e0cf;font-size:32px}span{font-size:22px;letter-spacing:3px}img{display:block;margin:auto;border-radius:16px}footer{height:100px;display:grid;place-items:center;font-size:32px;font-weight:600}</style><header><b>CampusGrid</b><span></span></header><img width=1440 height=900><footer></footer>`,
  );
  async function shot(p, file, section, label) {
    await p.waitForTimeout(550);
    const buf = await p.screenshot({ path: dir + "/" + file + ".png" });
    const i = list.length + 1;
    await caption.evaluate(
      async ([src, s, t]) => {
        const img = document.querySelector("img");
        img.src = src;
        await img.decode();
        document.querySelector("span").innerText = s;
        document.querySelector("footer").innerText = t;
      },
      [
        "data:image/png;base64," + buf.toString("base64"),
        String(i).padStart(2, "0") + "   /   " + section,
        label,
      ],
    );
    await caption.screenshot({ path: ".local/film/" + i + ".png" });
    list.push("file '" + i + ".png'\nduration 6");
    console.log(file);
  }
  async function login(role) {
    const p = await context.newPage();
    p.setDefaultTimeout(12000);
    await p.goto(origin + "/?add");
    if (role === "student")
      await shot(
        p,
        "welcome",
        "RESOURCE BOOKING",
        "One campus. Three roles. One shared schedule.",
      );
    await p.getByLabel("Email address").fill(role + "@example.org");
    await p.getByLabel("Password").fill(password);
    await p.getByRole("button", { name: "Sign in", exact: true }).click();
    await p.getByText("Networks Lab", { exact: true }).waitFor();
    return p;
  }
  const student = await login("student"),
    faculty = await login("faculty"),
    admin = await login("admin");
  const nav = (p, name) =>
    p.locator("nav").getByText(name, { exact: true }).click();
  await shot(
    student,
    "explore",
    "STUDENT",
    "Find a lab, room or piece of equipment and see what’s available.",
  );
  await student.getByText("Networks Lab", { exact: true }).click();
  const start = new Date(Date.now() + 10 * 60000);
  const date = new Date(
    +start - start.getTimezoneOffset() * 60000,
  ).toISOString();
  await student.locator("input[type=date]").fill(date.slice(0, 10));
  await student.locator("input[type=time]").fill(date.slice(11, 16));
  await shot(
    student,
    "request",
    "STUDENT",
    "Networks Lab requires a faculty review before the student can use it.",
  );
  await student.getByText("Request approval", { exact: true }).click();
  await student.getByText(/sent for approval/).waitFor();
  await nav(student, "My bookings");
  await student
    .getByText(/· pending/i)
    .first()
    .waitFor();
  await shot(
    student,
    "pending",
    "STUDENT",
    "The request is pending. It does not block a confirmed reservation.",
  );
  await nav(faculty, "Supervision");
  await faculty.getByText("Approve", { exact: true }).waitFor();
  await shot(
    faculty,
    "review",
    "FACULTY",
    "The assigned supervisor checks the requested time and decides.",
  );
  await faculty.getByText("Approve", { exact: true }).click();
  await faculty.getByText("Request confirmed").waitFor();
  await student.getByText("Get QR pass").first().waitFor();
  await shot(
    student,
    "confirmed",
    "LIVE UPDATES",
    "The student sees confirmation without refreshing the page.",
  );
  const response = student.waitForResponse((r) => r.url().endsWith("/pass"));
  await student.getByText("Get QR pass").first().click();
  const pass = (await (await response).json()).secret;
  await student.getByAltText("Single-use ticket").waitFor();
  await shot(
    student,
    "ticket",
    "STUDENT",
    "A short-lived QR pass links the reservation to check-in.",
  );
  await nav(faculty, "Check-in");
  await faculty.getByLabel("Single-use pass code").fill(pass);
  await faculty.getByText("Check in", { exact: true }).click();
  await faculty.getByText(/Checked in · Booking/).waitFor();
  await shot(
    faculty,
    "checkin",
    "FACULTY",
    "The server records attendance and consumes the pass in one transaction.",
  );
  await faculty.getByLabel("Single-use pass code").fill(pass);
  await faculty.getByText("Check in", { exact: true }).click();
  await faculty.getByText(/already used pass/).waitFor();
  await faculty.getByLabel("Single-use pass code").fill("");
  await shot(
    faculty,
    "replay",
    "REPLAY PROTECTION",
    "Submitting the same pass again fails.",
  );
  await nav(admin, "Audit log");
  await admin.getByText("Checked in", { exact: true }).waitFor();
  await shot(
    admin,
    "audit",
    "ADMINISTRATOR",
    "Follow the request, approval and check-in in the audit log.",
  );
  await nav(admin, "Analytics");
  await admin.getByText("Networks Lab", { exact: true }).waitFor();
  await shot(
    admin,
    "analytics",
    "ADMINISTRATOR",
    "Compare elapsed reservation hours and recorded visits over 30 days.",
  );
  await nav(admin, "Supervision");
  await admin.getByText("Resource assignments").waitFor();
  await shot(
    admin,
    "supervision",
    "ADMINISTRATOR",
    "Choose who supervises each resource and which labs require approval.",
  );
  assert.equal(list.length, 12);
} finally {
  await browser?.close();
  await shutdown();
  await stop();
}
writeFileSync(".local/film/list.txt", list.join("\n") + "\nfile '12.png'\n");
execFileSync(
  ffmpeg.path,
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    ".local/film/list.txt",
    "-vf",
    "fps=12,format=yuv420p",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "18",
    "-movflags",
    "+faststart",
    "-t",
    "72",
    "docs/media/CampusGrid.mp4",
  ],
  { windowsHide: true },
);
