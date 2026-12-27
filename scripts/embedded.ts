import EmbeddedPostgres from "embedded-postgres";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
export async function embedded(test = false) {
  const dir = resolve(".local", test ? "suite" : "dev");
  mkdirSync(dir, { recursive: true });
  const file = dir + "/secret";
  if (!existsSync(file))
    writeFileSync(file, randomBytes(24).toString("hex"), { mode: 0o600 });
  const password = readFileSync(file, "utf8"),
    port = test ? 55437 : 55438;
  const databaseDir = dir + "/data";
  const cluster = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password,
    port,
    persistent: true,
    authMethod: "scram-sha-256",
    onLog: () => {},
  });
  if (!existsSync(databaseDir + "/PG_VERSION")) await cluster.initialise();
  const ctl = resolve(
    "node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe",
  );
  if (process.platform === "win32")
    execFileSync(
      ctl,
      [
        "-D",
        databaseDir,
        "-o",
        "-p " + port + " -h 127.0.0.1",
        "-l",
        dir + "/postgres.log",
        "-w",
        "start",
      ],
      { windowsHide: true, stdio: "ignore" },
    );
  else await cluster.start();
  process.env.DATABASE_URL =
    "postgres://postgres:" + password + "@127.0.0.1:" + port + "/postgres";
  return async () => {
    if (process.platform === "win32")
      execFileSync(ctl, ["-D", databaseDir, "-m", "fast", "-w", "stop"], {
        windowsHide: true,
        stdio: "ignore",
      });
    else await cluster.stop();
  };
}
