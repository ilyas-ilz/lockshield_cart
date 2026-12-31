"use server";
import { defaultSettings } from "../default-settings";
import { updateTag } from "next/cache";
import { z } from "zod";
import { ROLES, type Role } from "@/core/crm";
import { siteHref } from "@/core/html";
import { toFils } from "@/core/money";
import { toE164 } from "@/core/phone";
import { testMail } from "@/core/email";
import { env } from "@/env";
import { auth, createStaff, dropTwoStep, endSessions, resetPassword, userId } from "../auth";
import { col } from "../db";
import { sendEmail, verifyEmail } from "../mailer";
import { leads } from "../repos/people";
import { act, audit, slow, type Result } from "../staff";
import type { Settings } from "../types";
type P = Result | null;
const users = () => col<any>("user");
const rolesOf = (f: FormData) => { const r = z.array(z.enum(ROLES)).parse(f.getAll("roles")); if (!r.length) throw new Error("Choose at least one role"); return [...new Set(r)] as Role[]; };
const person = async (id: string) => { const u = await users().findOne({ _id: userId(id) }); if (!u) throw new Error("Staff member not found"); return u; };
const otherAdmins = (id: string) => users().countDocuments({ _id: { $ne: userId(id) }, roles: "admin", active: { $ne: false } });
export const addStaff = async (_: P, f: FormData) => act(["admin"], async (s) => {
  const d = z.object({ name: z.string().trim().min(2, "Enter the full name").max(80), email: z.email("This email address looks wrong").max(160) }).parse({ name: f.get("name"), email: String(f.get("email") ?? "").trim() }), roles = rolesOf(f), r = await createStaff({ ...d, roles });
  await audit(s, "Added staff", d.name, { roles }); return { msg: `${d.name} can sign in with this one-time password`, secret: r.password }; });
export const editStaff = async (id: string, _: P, f: FormData) => act(["admin"], async (s) => {
  const u = await person(id), roles = rolesOf(f), name = z.string().trim().min(2, "Enter the full name").max(80).parse(f.get("name"));
  if (u.roles?.includes("admin") && !roles.includes("admin") && !(await otherAdmins(id))) throw new Error("There must always be one admin. Make someone else an admin first.");
  await users().updateOne({ _id: u._id }, { $set: { name, roles } }); await audit(s, "Changed staff", name, { from: u.roles, to: roles }); return "Saved. The new role works at once."; });
export const setOff = async (id: string, off: boolean) => act(["admin", "hr"], async (s) => { off = off === true; const u = await person(id); await users().updateOne({ _id: u._id }, { $set: { off } }); await audit(s, off ? "Marked as off" : "Marked as working", u.name); return off ? `${u.name} gets no new enquiries until switched back` : `${u.name} is working again`; });
export const newPass = async (id: string) => act(["admin"], async (s) => { const u = await person(id), secret = await resetPassword(id); await audit(s, "Reset password", u.name); return { msg: `New one-time password for ${u.name}`, secret }; });
/** Sends a real test email to the signed-in admin. Fails plainly when SMTP is not connected. */
export const testEmail = async (_: P, _f: FormData) => act(["admin"], async (s) => { await slow("email-test", 5, 10, s); await sendEmail(s.email, testMail(env.SITE_URL, s.name)); await audit(s, "Sent email test", s.email); return `Test email sent to ${s.email}. Check the inbox and spam folder.`; });
/** Emails a one-time reset link. The old password keeps working until the link is used,
    so a failed email never locks the person out. SMTP is verified before the token is made. */
export const emailReset = async (id: string) => act(["admin"], async (s) => { await slow("email-reset", 10, 10, s); const u = await person(id); if (u.active === false) throw new Error("This account is switched off. Switch it on first."); await verifyEmail(); await auth.api.requestPasswordReset({ body: { email: u.email, redirectTo: `${env.SITE_URL}/admin/reset-password/` } }); await audit(s, "Emailed password reset link", u.name); return `Reset link emailed to ${u.email}. It works once and expires in 1 hour.`; });
export const resetTwoStep = async (id: string) => act(["admin"], async (s) => { if (id === s.id) throw new Error("Turn off your own two-step sign-in under My account"); const u = await person(id); await dropTwoStep(id); await audit(s, "Turned off two-step sign-in", u.name); return `${u.name} can sign in with only the password and may set up a new phone`; });
/** Nothing is deleted. Open leads go back to the desk, so no customer is forgotten. */
export const setActive = async (id: string, active: boolean) => act(["admin"], async (s) => {
  active = active === true; if (id === s.id) throw new Error("You cannot switch off your own account"); const u = await person(id); if (!active && u.roles?.includes("admin") && !(await otherAdmins(id))) throw new Error("There must always be one admin");
  await users().updateOne({ _id: u._id }, { $set: { active } }); let n = 0;
  if (!active) { await endSessions(id); n = (await leads().updateMany({ ownerId: id, stage: { $in: ["New", "Contacted", "Quoted"] } }, { $set: { ownerId: null, assignedAt: null, updatedAt: new Date() } })).modifiedCount; await col<any>("customers").updateMany({ ownerId: id }, { $set: { ownerId: null } }); await col<any>("conversations").updateMany({ ownerId: id }, { $set: { ownerId: null } }); }
  await audit(s, active ? "Switched account on" : "Switched account off", u.name, { leadsReturned: n }); return active ? `${u.name} can sign in again` : `${u.name} can no longer sign in. ${n} open ${n === 1 ? "enquiry is" : "enquiries are"} waiting for a new owner.`; });

const t = (n: number) => z.string().trim().max(n).default(""), phone = z.string().transform((x, c) => { if (!x.trim()) return ""; const p = toE164(x); if (!p) { c.addIssue({ code: "custom", message: "This phone number looks wrong" }); return z.NEVER; } return p; });
const fils = z.string().transform((x, c) => { const v = toFils(x); if (v === null) { c.addIssue({ code: "custom", message: "Enter an amount such as 1000 or 25.50" }); return z.NEVER; } return v; });
const links = (max: number) => z.string().transform((x, c) => x.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, max).map((l) => { const i = l.lastIndexOf("|"), label = l.slice(0, i).trim().slice(0, 40), href = siteHref(l.slice(i + 1).trim()); if (i < 1 || !label || !/^(\/(?![\/\\])|https:\/\/)/.test(href)) c.addIssue({ code: "custom", message: `Write each link as: Name | /address/. Check the line “${l.slice(0, 60)}”` }); return { label, href }; }));
const PARTS = {
  company: z.object({ companyName: t(80).pipe(z.string().min(2, "Enter the shop name")), legalName: t(120), trn: z.string().transform((x) => x.replace(/\s/g, "")).refine((x) => !x || /^\d{15}$/.test(x), "A UAE TRN has 15 digits"), address: t(300), mapUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "The map link must start with https://" })]), hours: t(160), email: z.union([z.literal(""), z.email("This email address looks wrong")]), whatsapp: phone.refine((x) => x !== "", "The WhatsApp number is needed for orders"), phone2: phone, office: phone, bankDetails: t(800) }),
  money: z.object({ vat: z.coerce.number({ error: "Enter the default VAT percent" }).min(0, "VAT cannot be below 0%").max(100, "VAT cannot be over 100%"), pricesIncludeVat: z.enum(["yes", "no"]), defaultMargin: z.coerce.number({ error: "Enter the default profit percent" }).min(0, "Profit cannot be below 0%").max(1000, "Profit cannot be over 1000%"), vatConfirmed: z.string().optional(), free: fils, delivery: z.string() }).transform((d, c) => { const fee = d.delivery.trim() ? toFils(d.delivery) : null; if (d.delivery.trim() && fee === null) { c.addIssue({ code: "custom", message: "Enter the delivery charge as an amount, or leave it empty" }); return z.NEVER; } return { vatBps: Math.round(d.vat * 100), pricesIncludeVat: d.pricesIncludeVat === "yes", defaultMarginBps: Math.round(d.defaultMargin * 100), vatConfirmed: d.vatConfirmed === "on", freeDeliveryFromFils: d.free, deliveryFils: fee }; }),
  leads: z.object({ replyMinutes: z.coerce.number().int().min(5, "Use at least 5 minutes").max(2880), returnMinutes: z.coerce.number().int().min(0).max(10080), autoShare: z.string().optional() }).transform((d) => ({ ...d, autoShare: d.autoShare === "on" })),
  site: z.object({ announcement: t(140), productPoints: z.string().transform((x) => x.split("\n").map((l) => l.trim().slice(0, 80)).filter(Boolean).slice(0, 5)), headerMenu: links(7), footerTitle: t(120), title0: t(30), links0: links(10), title1: t(30), links1: links(10), title2: t(30), links2: links(10) }).transform((d) => ({ announcement: d.announcement, productPoints: d.productPoints, headerMenu: d.headerMenu, footerTitle: d.footerTitle, footerMenus: [{ title: d.title0, links: d.links0 }, { title: d.title1, links: d.links1 }, { title: d.title2, links: d.links2 }].filter((m) => m.title && m.links.length) })),
} as const;
export const saveSettings = async (part: keyof typeof PARTS, _: P, f: FormData) => act(["admin"], async (s) => { if (!Object.hasOwn(PARTS, part)) throw new Error("Unknown form"); const d = PARTS[part].parse(Object.fromEntries(f)); await col<Settings>("settings").updateOne({ _id: "site" }, { $set: d as Partial<Settings>, $setOnInsert: Object.fromEntries(Object.entries(defaultSettings()).filter(([k]) => k !== "_id" && !(k in d))) }, { upsert: true }); await audit(s, "Changed settings", part, d); updateTag("settings"); if (part === "money") updateTag("products"); /* product cards carry the resolved default VAT */ return "Saved. The website now shows this."; });
