import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { ObjectId } from "mongodb";
import { randomInt } from "node:crypto";
import { resetMail } from "@/core/email";
import { env } from "@/env";
import { sendEmail } from "./mailer";
import type { Role } from "@/core/crm";
import { client, col, db } from "./db";
/** Only plain text can name a person, never a database question sent in its place. */
export const userId = (id: string) => { if ((id as unknown) instanceof ObjectId) return id as unknown as ObjectId; if (typeof id !== "string") throw new Error("Staff member not found"); return (ObjectId.isValid(id) && id.length === 24 ? new ObjectId(id) : id); };
/** Staff only. Nobody can sign up; an admin creates each account. */
export const auth = betterAuth({
  database: mongodbAdapter(db, { client }), secret: env.BETTER_AUTH_SECRET, baseURL: env.SITE_URL, telemetry: { enabled: false },
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, maxPasswordLength: 128, resetPasswordTokenExpiresIn: 60 * 60, revokeSessionsOnPasswordReset: true,
    /* There is no /api/auth HTTP handler in this app (server actions only), so the emailed
       link goes straight to our reset page with Better Auth's one-time token. */
    sendResetPassword: async ({ user, token }) => { await sendEmail(user.email, resetMail({ siteUrl: env.SITE_URL, name: user.name, url: `${env.SITE_URL}/admin/reset-password/?token=${encodeURIComponent(token)}` })); },
    onPasswordReset: async ({ user }) => { await col<any>("user").updateOne({ _id: userId(user.id) }, { $set: { mustChange: false } }); await col("auditLog").insertOne({ staffId: user.id, name: user.name, action: "Reset own password by email link", target: user.email, change: null, at: new Date() } as any); } },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 12 }, rateLimit: { enabled: true, storage: "database" },
  user: { additionalFields: { roles: { type: "string[]", required: false, input: false }, active: { type: "boolean", required: false, input: false }, off: { type: "boolean", required: false, input: false }, mustChange: { type: "boolean", required: false, input: false } } },
  databaseHooks: { session: { create: { before: async (s) => { const u = await col<any>("user").findOne({ _id: userId(s.userId) }); if (!u || u.active === false) throw new APIError("FORBIDDEN", { message: "This account is switched off" }); return { data: s }; } } } },
  /* Optional second step: a code from an app on the person's phone. Secrets and spare codes are stored encrypted; ten wrong codes lock the step for 15 minutes. */
  plugins: [twoFactor({ issuer: "Lock Shield Cart" }), nextCookies()],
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
const mine = (id: string) => ({ $in: [id, userId(id)] });
/** Signs a person out everywhere, and forgets the devices that could skip the phone code. */
export async function endSessions(id: string) { await Promise.all([col<any>("session").deleteMany({ userId: mine(id) }), forgetDevices(id)]); }
const forgetDevices = (id: string) => col<any>("verification").deleteMany({ value: mine(id), identifier: /^trust-device-/ });
export type Device = { id: string; agent: string; at: Date; here: boolean };
export const devices = async (id: string, token: string): Promise<Device[]> => (await col<any>("session").find({ userId: mine(id), expiresAt: { $gt: new Date() } }, { projection: { userAgent: 1, updatedAt: 1, token: 1 } }).sort({ updatedAt: -1 }).limit(20).toArray()).map((x) => ({ id: String(x._id), agent: String(x.userAgent ?? ""), at: x.updatedAt, here: x.token === token }));
/** Keeps only the device in the person's hand. */
export async function endOtherSessions(id: string, token: string) { const [r] = await Promise.all([col<any>("session").deleteMany({ userId: mine(id), token: { $ne: token } }), forgetDevices(id)]); return r.deletedCount; }
export const hasTwoStep = async (id: string) => !!(await col<any>("user").findOne({ _id: userId(id) }, { projection: { twoFactorEnabled: 1 } }))?.twoFactorEnabled;
/** For a colleague who lost their phone and their spare codes. */
export async function dropTwoStep(id: string) { await col<any>("user").updateOne({ _id: userId(id) }, { $set: { twoFactorEnabled: false } }); await col<any>("twoFactor").deleteMany({ userId: mine(id) }); await endSessions(id); }
