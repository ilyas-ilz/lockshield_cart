/** npm run create-admin -- "Full name" name@example.com   Prints a one-time password in this window only. */
import { createStaff } from "@/server/auth";
import { client } from "@/server/db";
const [name, email] = process.argv.slice(2);
if (!name || !email?.includes("@")) { console.error('Use: npm run create-admin -- "Full name" name@example.com'); process.exit(1); }
try { const r = await createStaff({ name, email, roles: ["admin"] }); console.log(`Admin created. One-time password: ${r.password}\nSign in at /admin/login/ and choose a new password.`); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
await client.close();
