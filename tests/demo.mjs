import { chromium } from "playwright";
import express from "express";
import assert from "node:assert/strict";
const server = express()
  .use("/CampusGrid/tour", express.static("docs/media"))
  .use("/CampusGrid", express.static("demo-dist"))
  .listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const origin =
  process.argv[2] ||
  "http://127.0.0.1:" + server.address().port + "/CampusGrid/";
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
  headless: true,
});
try {
  const context = await browser.newContext();
  const failures = [];
  context.on("request", (r) => {
    if (r.url().includes("/api/")) failures.push(r.url());
  });
  async function enter(name) {
    const p = await context.newPage();
    p.on("pageerror", (e) => failures.push(e.message));
    p.setDefaultTimeout(14000);
    await p.goto(origin);
    await p.getByRole("link", { name: new RegExp(name) }).click();
    await p.getByText("Networks Lab", { exact: true }).waitFor();
    return p;
  }
  const s = await enter("Student");
  const f = await enter("Faculty");
  const a = await enter("Administrator");
  await s.getByText("Networks Lab", { exact: true }).click();
  const d = new Date(Date.now() + 86400000);
  await s
    .locator("input[type=date]")
    .fill(
      new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    );
  await s.locator("input[type=time]").fill("11:00");
  await s.getByText("Request approval", { exact: true }).click();
  await s.getByText(/sent for approval/).waitFor();
  await f.locator("nav").getByText("Supervision").click();
  await f
    .locator("section")
    .filter({ hasText: "student@example.org" })
    .getByRole("button", { name: "Approve", exact: true })
    .click();
  await f.getByText("Request confirmed").waitFor();
  await a.locator("nav").getByText("Audit log").click();
  await a
    .locator(".event")
    .filter({ hasText: "Networks Lab" })
    .filter({ hasText: "Confirmed" })
    .waitFor();
  await s.locator("nav").getByText("My bookings").click();
  await s
    .locator("section")
    .filter({ hasText: "Robotics Lab" })
    .getByText("Get QR pass")
    .click();
  await s.getByAltText("Single-use ticket").waitFor();
  await s.keyboard.press("Escape");
  await s.getByText("Exit demo").click();
  await s.setViewportSize({ width: 390, height: 844 });
  await s.getByText("Choose a dashboard").waitFor();
  assert.ok(
    await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await s.getByText("Guided tour").click();
  await s.locator("#screen").evaluate((img) => img.decode());
  assert.deepEqual(failures, []);
  console.log(
    "Verified",
    origin,
    "student request, faculty approval, audit event, QR, mobile width and tour. No API requests.",
  );
} finally {
  await browser.close();
  server.close();
}
