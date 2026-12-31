"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, endOtherSessions, endSessions, hasTwoStep, userId } from "../auth";
import { col } from "../db";
import { weakPassword } from "@/core/passwords";
import { allow, visitor } from "../rate-limit";
import { emailFor, firstAdmin, setupHint } from "../first-admin";
import { qrSvg } from "@/core/qr";
import { act, audit, currentStaff, type Result } from "../staff";
export type LoginState = { error?: string; email?: string; step?: "code" };
export async function signIn(_: LoginState, f: FormData): Promise<LoginState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase().slice(0, 200), password = String(f.get("password") ?? "").slice(0, 200);
  /* The tight limit counts one name from one connection, so a stranger cannot lock staff out. The wide one stops many connections guessing together. */
  if (!(await allow("login", 20, 15)) || !(await allow("login-email", 8, 15, `${email}|${await visitor()}`)) || !(await allow("login-name", 100, 15, email))) {
    if (await allow("login-note", 1, 60, email)) await audit({ id: "", name: "Unknown visitor" }, "Too many wrong sign-ins", email.slice(0, 80)); return { email, error: "Too many tries. Wait 15 minutes, then try again." };
  }
  await firstAdmin(email, password); const address = await emailFor(email);
  /* An unknown name takes as long as a wrong password, so nobody can find out which names exist. */
  let r: any; try { r = await auth.api.signInEmail({ body: { email: address ?? "nobody@staff.invalid", password }, headers: await headers() }); if (!r.twoFactorRedirect) await audit({ id: String(r.user.id), name: r.user.name }, "Signed in", address ?? email); } catch { return { email, error: (await setupHint().catch(() => null)) ?? "The sign-in name or password is not right" }; }
  if (r.twoFactorRedirect) return { email, step: "code" }; /* the password was right; nobody is signed in until the phone code is right too */
  redirect("/admin/");
}
/** Second step: six digits from the phone app, or one of the spare codes. */
export async function signInCode(_: LoginState, f: FormData): Promise<LoginState> {
  const code = String(f.get("code") ?? "").replace(/\s/g, "").slice(0, 20), body = { code, trustDevice: f.get("trust") === "on" }, h = await headers();
  if (!(await allow("login-code", 12, 15))) return { step: "code", error: "Too many tries. Wait 15 minutes, then sign in again." };
  try { const r: any = /^\d{6}$/.test(code) ? await auth.api.verifyTOTP({ body, headers: h }) : await auth.api.verifyBackupCode({ body, headers: h }); await audit({ id: String(r.user.id), name: r.user.name }, "Signed in", /^\d{6}$/.test(code) ? "with phone code" : "with a spare code"); }
  catch (e) { const c = (e as { body?: { code?: string } }).body?.code ?? ""; return /COOKIE|TOO_MANY/.test(c) ? { error: "That took too long or had too many wrong codes. Sign in again." } : { step: "code", error: /LOCKED/.test(c) ? "Too many wrong codes. Wait 15 minutes, then try again." : "This code is not right. Use the newest code from the app." }; }
  redirect("/admin/");
}
export type TwoStep = { error?: string; qr?: string; key?: string; link?: string; codes?: string[]; done?: true };
/** Starts two-step sign-in. It is on only after the first code from the phone was right, so nobody locks themselves out. */
export async function twoStepStart(_: TwoStep, f: FormData): Promise<TwoStep> {
  const s = await currentStaff(); if (!s || s.mustChange) redirect("/admin/login/"); if (!(await allow("password", 8, 15, s.id))) return { error: "Too many tries. Wait 15 minutes." };
  try { const r: any = await auth.api.enableTwoFactor({ body: { password: String(f.get("password") ?? "").slice(0, 200), method: "totp" }, headers: await headers() }); return { qr: qrSvg(r.totpURI), link: r.totpURI, key: new URL(r.totpURI).searchParams.get("secret") ?? "", codes: r.backupCodes }; }
  catch (e) { return { error: (e as { body?: { code?: string } }).body?.code === "TOTP_ALREADY_ENABLED" ? "Two-step sign-in is already on" : "The password is not right" }; }
}
export const twoStepConfirm = async (_: Result | null, f: FormData) => act([], async (s) => {
  if (!(await allow("two-step", 10, 15, s.id))) throw new Error("Too many tries. Wait 15 minutes."); const code = String(f.get("code") ?? "").replace(/\s/g, "").slice(0, 10);
  try { await auth.api.verifyTOTP({ body: { code }, headers: await headers() }); } catch { throw new Error("This code is not right. Type the newest code from the app."); }
  await audit(s, "Turned on two-step sign-in", s.name); return "Two-step sign-in is on"; });
export const twoStepStop = async (_: Result | null, f: FormData) => act([], async (s) => {
  if (!(await allow("password", 8, 15, s.id))) throw new Error("Too many tries. Wait 15 minutes."); if (!(await hasTwoStep(s.id))) throw new Error("Two-step sign-in is already off");
  try { await auth.api.disableTwoFactor({ body: { password: String(f.get("password") ?? "").slice(0, 200) }, headers: await headers() }); } catch { throw new Error("The password is not right"); }
  await audit(s, "Turned off two-step sign-in", s.name); return "Two-step sign-in is off"; });
export const signOutOthers = async () => act([], async (s) => { const now = await auth.api.getSession({ headers: await headers() }); if (!now) throw new Error("Sign in again"); const n = await endOtherSessions(s.id, now.session.token); await audit(s, "Signed out other devices", s.name, { n }); return n ? `Signed out on ${n} other ${n === 1 ? "device" : "devices"}` : "No other device was signed in"; });
export async function signOut() { try { await auth.api.signOut({ headers: await headers() }); } catch { /* already signed out */ } redirect("/admin/login/"); }
/** Finishes the emailed reset link. The token is one-time and expires in an hour (Better Auth). */
export async function resetWithToken(_: LoginState, f: FormData): Promise<LoginState> {
  const token = String(f.get("token") ?? "").trim().slice(0, 200);
  const r = z.object({ next: z.string().min(10, "Use at least 10 characters").max(128), again: z.string() }).refine((v) => v.next === v.again, "The two new passwords are different").safeParse(Object.fromEntries(f));
  if (!token) return { error: "This reset link is incomplete. Ask your admin to email a new one." };
  if (!r.success) return { error: r.error.issues[0]!.message };
  const weak = weakPassword(r.data.next); if (weak) return { error: weak };
  if (!(await allow("reset-token", 10, 15, await visitor()))) return { error: "Too many tries. Wait 15 minutes." };
  try { await auth.api.resetPassword({ body: { newPassword: r.data.next, token } }); }
  catch { return { error: "This reset link has expired or was already used. Ask your admin to email a new one." }; }
  redirect("/admin/login/?changed=1");
}
export async function changePassword(_: LoginState, f: FormData): Promise<LoginState> {
  const s = await currentStaff(); if (!s) redirect("/admin/login/"); const r = z.object({ old: z.string().min(1, "Enter your current password").max(200), next: z.string().min(10, "Use at least 10 characters").max(128), again: z.string() }).refine((v) => v.next === v.again, "The two new passwords are different").refine((v) => v.next !== v.old, "Choose a password you have not used here").safeParse(Object.fromEntries(f));
  if (!r.success) return { error: r.error.issues[0]!.message }; const weak = weakPassword(r.data.next, [s.name, s.email]); if (weak) return { error: weak }; if (!(await allow("password", 8, 15, s.id))) return { error: "Too many tries. Wait 15 minutes." };
  try { await auth.api.changePassword({ body: { currentPassword: r.data.old, newPassword: r.data.next }, headers: await headers() }); } catch { return { error: "The current password is not right" }; }
  await col<any>("user").updateOne({ _id: userId(s.id) }, { $set: { mustChange: false } }); await audit(s, "Changed own password", s.name); await endSessions(s.id); redirect("/admin/login/?changed=1");
}
