"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, endSessions, userId } from "../auth";
import { col } from "../db";
import { weakPassword } from "@/core/passwords";
import { allow, visitor } from "../rate-limit";
import { emailFor, firstAdmin, setupHint } from "../first-admin";
import { audit, currentStaff } from "../staff";
export type LoginState = { error?: string; email?: string };
export async function signIn(_: LoginState, f: FormData): Promise<LoginState> {
  const email = String(f.get("email") ?? "").trim().toLowerCase().slice(0, 200), password = String(f.get("password") ?? "").slice(0, 200);
  /* The tight limit counts one name from one connection, so a stranger cannot lock staff out. The wide one stops many connections guessing together. */
  if (!(await allow("login", 20, 15)) || !(await allow("login-email", 8, 15, `${email}|${await visitor()}`)) || !(await allow("login-name", 100, 15, email))) {
    if (await allow("login-note", 1, 60, email)) await audit({ id: "", name: "Unknown visitor" }, "Too many wrong sign-ins", email.slice(0, 80)); return { email, error: "Too many tries. Wait 15 minutes, then try again." };
  }
  await firstAdmin(email, password); const address = await emailFor(email);
  /* An unknown name takes as long as a wrong password, so nobody can find out which names exist. */
  try { const r = await auth.api.signInEmail({ body: { email: address ?? "nobody@staff.invalid", password }, headers: await headers() }); await audit({ id: String(r.user.id), name: r.user.name }, "Signed in", address ?? email); } catch { return { email, error: (await setupHint().catch(() => null)) ?? "The sign-in name or password is not right" }; }
  redirect("/admin/");
}
export async function signOut() { try { await auth.api.signOut({ headers: await headers() }); } catch { /* already signed out */ } redirect("/admin/login/"); }
export async function changePassword(_: LoginState, f: FormData): Promise<LoginState> {
  const s = await currentStaff(); if (!s) redirect("/admin/login/"); const r = z.object({ old: z.string().min(1, "Enter your current password").max(200), next: z.string().min(10, "Use at least 10 characters").max(128), again: z.string() }).refine((v) => v.next === v.again, "The two new passwords are different").refine((v) => v.next !== v.old, "Choose a password you have not used here").safeParse(Object.fromEntries(f));
  if (!r.success) return { error: r.error.issues[0]!.message }; const weak = weakPassword(r.data.next, [s.name, s.email]); if (weak) return { error: weak }; if (!(await allow("password", 8, 15, s.id))) return { error: "Too many tries. Wait 15 minutes." };
  try { await auth.api.changePassword({ body: { currentPassword: r.data.old, newPassword: r.data.next }, headers: await headers() }); } catch { return { error: "The current password is not right" }; }
  await col<any>("user").updateOne({ _id: userId(s.id) }, { $set: { mustChange: false } }); await audit(s, "Changed own password", s.name); await endSessions(s.id); redirect("/admin/login/?changed=1");
}
