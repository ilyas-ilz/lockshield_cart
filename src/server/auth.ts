import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { ObjectId } from "mongodb";
import { randomInt } from "node:crypto";
import { env } from "@/env";
import type { Role } from "@/core/crm";
import { client, col, db } from "./db";
/** Only plain text can name a person, never a database question sent in its place. */
export const userId = (id: string) => { if ((id as unknown) instanceof ObjectId) return id as unknown as ObjectId; if (typeof id !== "string") throw new Error("Staff member not found"); return (ObjectId.isValid(id) && id.length === 24 ? new ObjectId(id) : id); };
/** Staff only. Nobody can sign up; an admin creates each account. */
export const auth = betterAuth({
  database: mongodbAdapter(db, { client }), secret: env.BETTER_AUTH_SECRET, baseURL: env.SITE_URL, telemetry: { enabled: false },
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, maxPasswordLength: 128 },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 12 }, rateLimit: { enabled: true, storage: "database" },
  user: { additionalFields: { roles: { type: "string[]", required: false, input: false }, active: { type: "boolean", required: false, input: false }, off: { type: "boolean", required: false, input: false }, mustChange: { type: "boolean", required: false, input: false } } },
  databaseHooks: { session: { create: { before: async (s) => { const u = await col<any>("user").findOne({ _id: userId(s.userId) }); if (!u || u.active === false) throw new APIError("FORBIDDEN", { message: "This account is switched off" }); return { data: s }; } } } },
  plugins: [nextCookies()],
});
/** Easy to read out on the phone: no 0, O, 1, l or I. */
export const newPassword = () => Array.from({ length: 14 }, () => "abcdefghjkmnpqrstuvwxyzACDEFGHJKMNPQRTUVWXY2345679"[randomInt(50)]).join("");
export async function createStaff(i: { name: string; email: string; roles: Role[]; password?: string; mustChange?: boolean }) {
  const ctx = await auth.$context, email = i.email.trim().toLowerCase(), password = i.password ?? newPassword();
  if (await ctx.internalAdapter.findUserByEmail(email)) throw new Error("Someone already uses this email address");
  const u = await ctx.internalAdapter.createUser({ name: i.name, email, emailVerified: true, roles: i.roles, active: true, off: false, mustChange: i.mustChange ?? true }, { method: "admin" });
  await ctx.internalAdapter.linkAccount({ userId: u.id, accountId: u.id, providerId: "credential", password: await ctx.password.hash(password) });
  return { id: u.id, password };
}
export async function resetPassword(id: string) { const ctx = await auth.$context, password = newPassword(); await ctx.internalAdapter.updatePassword(id, await ctx.password.hash(password)); await col<any>("user").updateOne({ _id: userId(id) }, { $set: { mustChange: true } }); await endSessions(id); return password; }
export const endSessions = (id: string) => col<any>("session").deleteMany({ userId: { $in: [id, userId(id)] } });
