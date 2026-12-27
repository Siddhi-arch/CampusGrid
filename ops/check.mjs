// Suitable for a cron monitor. Non-zero status signals a failing dependency.
const origin = process.env.PUBLIC_URL || "http://127.0.0.1:3000";
const start = performance.now();
try {
  const result = await fetch(new URL("/api/health", origin), {
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!result.ok || !(await result.json()).ok)
    throw Error("Health check failed");
  console.log(
    JSON.stringify({
      healthy: true,
      utc: new Date(),
      ms: Math.round(performance.now() - start),
    }),
  );
} catch {
  console.error(JSON.stringify({ healthy: false, utc: new Date() }));
  process.exitCode = 1;
}
