import { registration, hash, db, transaction, audit } from "./db.js";
import { z } from "zod";
export async function account() {
  const { name, email, password, role } = registration
    .extend({ role: z.enum(["faculty", "admin"]) })
    .parse({
      name: process.env.ACCOUNT_NAME,
      email: process.env.ACCOUNT_EMAIL,
      password: process.env.ACCOUNT_PASSWORD,
      role: process.env.ACCOUNT_ROLE,
    });
  const encoded = await hash(password);
  await transaction(async (c) => {
    const u = (
      await c.query(
        "INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING id",
        [name, email, encoded, role],
      )
    ).rows[0];
    await audit(c, u.id, "provision", { role });
  });
  console.log("Staff account created");
}
if (process.argv[1]?.endsWith("account.ts")) {
  await account();
  await db.end();
}
