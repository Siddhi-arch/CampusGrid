import { embedded } from "./embedded.js";
const stop = await embedded();
try {
  process.env.SEED = "true";
  if (process.argv.includes("--account")) {
    const { setup, db } = await import("../server/db.js");
    await setup(true);
    await (await import("../server/account.js")).account();
    await db.end();
    await stop();
  } else {
    const { shutdown } = await import("../server/main.js");
    let closing = false;
    async function close() {
      if (closing) return;
      closing = true;
      try {
        await shutdown();
      } finally {
        await stop();
      }
    }
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
  }
} catch (e) {
  await stop();
  throw e;
}
