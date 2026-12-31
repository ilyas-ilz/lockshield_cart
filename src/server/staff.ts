import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { has, onlyOwn } from "@/core/access";
import type { Role } from "@/core/crm";
import { auth, userId } from "./auth";
import { col } from "./db";
import { allow, staffCalm } from "./rate-limit";
export type Staff = { id: string; name: string; email: string; roles: Role[]; own: boolean; mustChange: boolean; off: boolean };
/** Reads roles from the database on every request, so a change of role works at once. */
export const currentStaff = cache(async (): Promise<Staff | null> => {
  const s = await auth.api.getSession({ headers: await headers() }); if (!s) return null;
  const u = await col<any>("user").findOne({ _id: userId(s.user.id) }); if (!u || u.active === false) return null;
  const roles = (u.roles ?? []) as Role[]; return { id: String(u._id), name: u.name, email: u.email, roles, own: onlyOwn(roles), mustChange: !!u.mustChange, off: !!u.off };
});
export class Denied extends Error { constructor() { super("Your role cannot do this. Ask an admin."); } }
/** For pages. Signed-out people go to sign-in; others go home. */
export async function pageRole(...need: Role[]) { const s = await currentStaff(); if (!s) redirect("/admin/login/"); if (s.mustChange) redirect("/admin/password/"); if (need.length && !has(s.roles, need)) redirect("/admin/?denied=1"); return s; }
/** For file and list addresses. Nobody gets data before changing a one-time password. */
export async function routeStaff(...need: Role[]) { const s = await currentStaff(); return s && !s.mustChange && (!need.length || has(s.roles, need)) && staffCalm(s.id) ? s : null; }
/** For actions. Checked on the server every time, whatever the screen shows. */
export async function requireRole(...need: Role[]) { const s = await currentStaff(); if (!s || s.mustChange || (need.length && !has(s.roles, need))) throw new Denied(); return s; }
export const audit = (s: Pick<Staff, "id" | "name">, action: string, target: string, change?: unknown) => col("auditLog").insertOne({ staffId: s.id, name: s.name, action, target, change: change === undefined ? null : JSON.stringify(change).slice(0, 4000), at: new Date() } as any);

/** A ceiling for work that costs money or load, counted per staff member. */
export async function slow(name: string, limit: number, minutes: number, s: Pick<Staff, "id">) { if (!(await allow(name, limit, minutes, s.id))) throw new Error("That is a lot in a short time. Wait a few minutes and try again."); }

export type Result = { ok: true; msg: string; href?: string; secret?: string; at: number } | { ok: false; error: string; at: number };
type Out = string | { msg: string; href?: string; secret?: string };
/** Only sentences this shop wrote itself reach the screen. Messages from the database, storage or network stay in the log. */
export const sayable = (e: unknown): e is Error => e instanceof Error && (e.constructor === Error || e instanceof Denied || e.name === "Conflict") && !("code" in e) && !("$metadata" in e) && !("errno" in e);
/** Every admin action: check the role, do the work, refresh the screens, and turn any problem into one plain sentence. */
export async function act(need: Role[], work: (s: Staff) => Promise<Out>): Promise<Result> {
  try { const s = await requireRole(...need); if (!staffCalm(s.id)) throw new Error("Too many changes at once. Wait a minute and try again."); const o = await work(s); revalidatePath("/admin", "layout"); return { ok: true, at: Date.now(), ...(typeof o === "string" ? { msg: o } : o) }; }
  catch (e) {
    if (e instanceof z.ZodError) return { ok: false, at: Date.now(), error: e.issues[0]?.message ?? "Please check the form" };
    if (!sayable(e)) { console.error(e); return { ok: false, at: Date.now(), error: (e as { code?: number } | null)?.code === 11000 ? "This already exists. Use a different value." : "Something went wrong and nothing was saved. Please try again." }; }
    return { ok: false, at: Date.now(), error: e.message };
  }
}
