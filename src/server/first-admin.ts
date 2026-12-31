import { createHash, timingSafeEqual } from "node:crypto";
import { env, isLiveDomain } from "@/env";
import { createStaff } from "./auth";
import { col } from "./db";

const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
/** Signing in works with an email address or, for the first admin, a plain username. */
export async function emailFor(login: string) {
  if (login.includes("@")) return login;
  return ((await col<any>("user").findOne({ username: login }, { projection: { email: 1 } }))?.email as string | undefined) ?? null;
}
/** Makes the first admin from ADMIN_USERNAME and ADMIN_PASSWORD. Does nothing once any admin exists, so the settings cannot be used to get back in later. */
export async function firstAdmin(login: string, password: string) {
  const name = env.ADMIN_USERNAME?.trim().toLowerCase(), pass = env.ADMIN_PASSWORD;
  if (!name || !pass || pass.length < 10) return;
  const ok = [same(login, name), same(password, pass)].every(Boolean);
  if (!ok) return;
  /* One at a time: a second press while the first is still working stops here. The hold ends by itself after a minute. */
  const hold = col<any>("rateLimits"), now = new Date();
  try { await hold.updateOne({ _id: "first-admin", until: { $lt: now } }, { $set: { until: new Date(now.getTime() + 60_000) } }, { upsert: true }); } catch { return; }
  try {
    if (await col<any>("user").countDocuments({ roles: "admin" }, { limit: 1 })) return;
    const email = name.includes("@") ? name : `${name.replace(/[^a-z0-9._-]/g, "-")}@staff.invalid`;
    await createStaff({ name: "Admin", email, roles: ["admin"], password: pass, mustChange: false });
    if (!name.includes("@")) await col<any>("user").updateOne({ email }, { $set: { username: name } });
  } finally { await hold.deleteOne({ _id: "first-admin" }); }
}
/** While the shop has no admin yet, says why the sign-in did not work. Once an admin exists it says nothing. */
export async function setupHint() {
  if (await col<any>("user").countDocuments({ roles: "admin" }, { limit: 1 })) return null;
  if (isLiveDomain) return "This shop has no admin yet. Ask the person who set up the website."; /* a public address never explains its own set-up */
  if (!env.ADMIN_USERNAME?.trim() || !env.ADMIN_PASSWORD) return "This shop has no admin yet. Put ADMIN_USERNAME and ADMIN_PASSWORD in the .env file, then start the website again.";
  if (env.ADMIN_PASSWORD.length < 10) return "This shop has no admin yet, because ADMIN_PASSWORD in the .env file is shorter than 10 characters. Make it longer, then start the website again.";
  return "This shop has no admin yet. Sign in with exactly the ADMIN_USERNAME and ADMIN_PASSWORD from the .env file.";
}
