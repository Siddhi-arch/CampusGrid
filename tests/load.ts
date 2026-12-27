import assert from "node:assert/strict";
import { fixture, slot } from "./support.js";
const { signup, close, api, db } = await fixture();
try {
  const users = await Promise.all(
    Array.from({ length: 8 }, (_, i) => signup(i)),
  );
  const start = performance.now(),
    samples: number[] = [];
  for (let round = 0; round < 10; round++) {
    const v = slot(30 + round * 75);
    const results = await Promise.all(
      Array.from({ length: 20 }, async (_, i) => {
        const before = performance.now();
        const response = await api("bookings", v, users[i % 8]);
        await response.text();
        samples.push(performance.now() - before);
        return response.status;
      }),
    );
    assert.equal(results.filter((n) => n === 201).length, 1);
    assert.equal(results.filter((n) => n === 409).length, 19);
  }
  const seconds = (performance.now() - start) / 1000;
  assert.equal(
    (await db.query("SELECT * FROM bookings WHERE status='confirmed'"))
      .rowCount,
    10,
  );
  samples.sort((a, b) => a - b);
  console.log({
    requests: samples.length,
    confirmed: 10,
    conflicts: 190,
    seconds,
    rps: 200 / seconds,
    p50_ms: samples[99],
    p95_ms: samples[189],
    max_ms: samples[199],
  });
} finally {
  await close();
}
