"use server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { EMIRATES, LOST_REASONS, SOURCES, STAGES, type Source } from "@/core/crm";
import { normalizeTags } from "@/core/crm-plus";
import { fromDay, pastDueError } from "@/core/dates";
import { toE164 } from "@/core/phone";
import { col, inTransaction } from "../db";
import { later } from "../later";
import { assignLead, createLead, markReplied, mayKeep, shareLeads } from "../repos/leads";
import { customers, leads, log } from "../repos/people";
import { orders } from "../repos/orders";
import { releaseForOrder } from "../repos/stock";
import { noReplyNeeded } from "../repos/conversations";
import { sendText } from "../whatsapp/client";
import { act, audit, Denied, slow, type Result, type Staff } from "../staff";
const oid = (s: string) => { if (typeof s !== "string" || !/^[a-f0-9]{24}$/.test(s)) throw new Error("Record not found"); return new ObjectId(s); };
const str = (f: FormData, k: string, n = 2000) => String(f.get(k) ?? "").trim().slice(0, n);
async function myLead(s: Staff, id: string) { const l = await leads().findOne({ _id: oid(id) }); if (!l) throw new Error("Enquiry not found"); if (s.own && l.ownerId !== s.id) throw new Denied(); return l; }
async function myCustomer(s: Staff, id: string) { const c = await customers().findOne({ _id: oid(id) }); if (!c) throw new Error("Customer not found"); if (s.own && c.ownerId !== s.id) throw new Denied(); return c; }
type P = Result | null;
export const assign = async (id: string, expect: string | null, _: P, f: FormData) => act(["hr"], async (s) => { if (expect !== null && typeof expect !== "string") throw new Error("Reload the page and try again"); const to = str(f, "staffId"), r = await assignLead(oid(id).toHexString(), to, s.name, expect); if (!r.ok) throw new Error(`${r.owner} already has this enquiry. The list is now up to date.`); await audit(s, "Gave an enquiry to someone", id, { to }); return "Enquiry given"; });
export const shareAll = async () => act(["hr"], async (s) => { const n = await shareLeads(null, s.name); if (!n) throw new Error("There is nobody to give enquiries to, or none is waiting"); return `${n} ${n === 1 ? "enquiry" : "enquiries"} shared`; });
export const setStage = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const l = await myLead(s, id), stage = z.enum(STAGES).parse(f.get("stage")); if (stage === l.stage) return "Nothing changed";
  const reason = stage === "Lost" ? z.enum(LOST_REASONS, { error: "Choose why it was lost" }).parse(f.get("lostReason")) : null;
  const movedAt = new Date(); await leads().updateOne({ _id: l._id }, { $set: { stage, lostReason: reason, updatedAt: movedAt, ...((stage === "Lost" || stage === "Won") && { waitingSince: null, followUpAt: null }) } }); await log({ customerId: l.customerId, leadId: l._id, kind: "stage", title: `${s.name} moved this from ${l.stage} to ${stage}`, text: reason ?? "" });
  later("Automation failed", async () => (await import("../repos/automations")).runAutomations({ trigger: "lead-stage", eventId: `lead:${id}:${stage}:${movedAt.getTime()}`, leadId: id, customerId: String(l.customerId), stage }));
  /* A Lost lead must not leave a live New order behind for the orders team. Only a still-New order is cancelled; anything further along is left for the orders team to judge. The conditional update and version bump match changeOrder, so an open order page sees a conflict instead of overwriting this. The reserved stock goes back on the shelf in the same step. */
  if (stage === "Lost" && l.orderId) { const now = new Date(), o = await inTransaction(async (t) => { const x = await orders().findOneAndUpdate({ _id: l.orderId!, status: "New" }, { $set: { status: "Cancelled", stockReserved: false, updatedAt: now }, $inc: { version: 1 }, $push: { history: { at: now, by: s.name, text: "Cancelled: enquiry marked Lost" } } }, { returnDocument: "after", session: t }); if (x) await releaseForOrder(x._id, s.name, t); return x; }); if (o) { await log({ customerId: l.customerId, leadId: l._id, kind: "order", title: `Order ${o.no}: Cancelled`, text: "Enquiry marked Lost", by: s.name }); return `Moved to Lost and cancelled order ${o.no}`; } }
  return `Moved to ${stage}`; });
export const addNote = async (customerId: string, leadId: string | null, _: P, f: FormData) => act(["hr", "sales", "orders", "accounts"], async (s) => { /* On a lead of their own, sales can always write a note; without one, the customer must be theirs. */ const lead = leadId ? await myLead(s, leadId) : null, customer = lead ? lead.customerId : (await myCustomer(s, customerId))._id, text = str(f, "text", 3000); if (!text) throw new Error("Write the note first"); if (!customer.equals(oid(customerId))) throw new Denied(); await log({ customerId: customer, leadId: leadId ? oid(leadId) : null, kind: "note", title: `${s.name} added a note`, text }); return "Note saved"; });
export const setFollowUp = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => { const l = await myLead(s, id), day = str(f, "date"), at = day ? fromDay(day, str(f, "time") || "09:00") : null; if (day && !at) throw new Error("Choose a real date"); const past = pastDueError(at); if (past) throw new Error(past); await leads().updateOne({ _id: l._id }, { $set: { followUpAt: at, updatedAt: new Date() } }); return at ? "Follow-up set" : "Follow-up removed"; });
export const replied = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => { const l = await myLead(s, id); await markReplied(l._id, s.name, z.enum(["WhatsApp", "Phone call", "Email", "In person"]).parse(f.get("how"))); return "Marked as replied"; });
export const addLead = async (_: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const d = z.object({ name: z.string().trim().min(2, "Enter a name").max(100), phone: z.string().transform((x, c) => toE164(x) ?? (c.addIssue({ code: "custom", message: "Enter a full phone number" }), z.NEVER)), company: z.string().trim().max(120), emirate: z.union([z.literal(""), z.enum(EMIRATES)]), source: z.enum(Object.keys(SOURCES) as [Source, ...Source[]]), summary: z.string().trim().min(3, "Write what they need").max(200), message: z.string().trim().max(3000) }).parse(Object.fromEntries(f));
  const before = s.own ? await customers().findOne({ $or: [{ phone: d.phone }, { mergedPhones: d.phone }] }, { projection: { ownerId: 1 } }) : null, keep = s.own && mayKeep(before, s.id), { leadId } = await createLead({ ...(keep && { keepFor: { id: s.id, by: s.name } }), contact: { name: d.name, phone: d.phone, company: d.company, emirate: d.emirate }, source: d.source, summary: d.summary, message: d.message }); if (s.own && !keep) { const l = await leads().findOne({ _id: oid(leadId) }); if (l?.ownerId !== s.id) return { msg: "Enquiry added. This customer is already known, so HR will give it to someone.", href: "/admin/leads/" }; } return { msg: "Enquiry added", href: `/admin/leads/${leadId}/` }; });
export const editCustomer = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders", "accounts"], async (s) => {
  const c = await myCustomer(s, id), d = z.object({ name: z.string().trim().min(2, "Enter a name").max(100), company: z.string().trim().max(120), email: z.union([z.literal(""), z.email("This email address looks wrong")]), trn: z.string().transform((x) => x.replace(/\s/g, "")).refine((x) => !x || /^\d{15}$/.test(x), "A UAE TRN has 15 digits"), emirate: z.union([z.literal(""), z.enum(EMIRATES)]), address: z.string().trim().max(300) }).parse(Object.fromEntries(f));
  await customers().updateOne({ _id: c._id }, { $set: d }); await audit(s, "Edited customer", c.phone, d); return "Customer saved"; });
/** Moves all history to one record. The removed phone keeps pointing to it, so later messages still match. */
export const mergeCustomer = async (keepId: string, _: P, f: FormData) => act(["hr"], async (s) => {
  const phone = toE164(str(f, "phone")); if (!phone) throw new Error("Enter the other customer's phone number");
  await inTransaction(async (t) => {
    const keep = await customers().findOne({ _id: oid(keepId) }, { session: t }), gone = await customers().findOne({ phone }, { session: t }); if (!keep || !gone) throw new Error("No customer has this number"); if (keep._id.equals(gone._id)) throw new Error("This is the same customer");
    for (const n of ["leads", "orders", "quotes", "invoices", "activities", "conversations"]) await col<any>(n).updateMany({ customerId: gone._id }, { $set: { customerId: keep._id } }, { session: t });
    /* A STOP on either number counts for the person. Tags and extra fields of both records are kept. */
    const out = [keep, gone].find((x) => x.consent?.whatsapp === "opted-out"), consent = out?.consent ?? (keep.consent?.whatsapp === "opted-in" ? keep.consent : gone.consent ?? keep.consent), extra = { tags: normalizeTags([...(keep.tags ?? []), ...(gone.tags ?? [])]), customFields: { ...(gone.customFields ?? {}), ...(keep.customFields ?? {}) }, ...(consent && { consent }) };
    await customers().deleteOne({ _id: gone._id }, { session: t }); const fill = Object.fromEntries((["email", "company", "trn", "emirate", "address"] as const).filter((k) => !keep[k] && gone[k]).map((k) => [k, gone[k]]));
    await customers().updateOne({ _id: keep._id }, { $set: { ...fill, ...extra, ownerId: keep.ownerId ?? gone.ownerId, mergedPhones: [...new Set([...keep.mergedPhones, gone.phone, ...gone.mergedPhones])] } }, { session: t }); await log({ customerId: keep._id, kind: "note", title: `${s.name} joined two records`, text: `${gone.name}, ${gone.phone}` }, t);
  }); await audit(s, "Merged customers", keepId, { phone }); return "The two records are now one"; });
export const cartDone = async (id: string) => act(["hr"], async (s) => { const r = await col<any>("carts").updateOne({ _id: String(id) }, { $set: { contacted: { by: s.name, at: new Date() } } }); if (!r.matchedCount) throw new Error("This cart is no longer in the list"); return "Marked as contacted"; });
export const readNotices = async () => act([], async (s) => { await col("notices").updateMany({ staffId: s.id, readAt: null }, { $set: { readAt: new Date() } }); return "All read"; });
async function myChat(s: Staff, id: string) { const c = await col<any>("conversations").findOne({ _id: oid(id) }); if (!c) throw new Error("Chat not found"); if (s.own && c.ownerId !== s.id) throw new Denied(); return c; }
export const chatReply = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => { await myChat(s, id); await slow("wa-send", 120, 60, s); const text = str(f, "text", 4000); if (!text) throw new Error("Write a reply first"); await sendText(id, s.name, text); return "Sent"; });
export const chatDone = async (id: string) => act(["hr", "sales", "orders"], async (s) => { await myChat(s, id); await noReplyNeeded(id, s.name); return "Cleared"; });
export const leadDone = async (id: string) => act(["hr", "sales"], async (s) => { const l = await myLead(s, id); await leads().updateOne({ _id: l._id }, { $set: { waitingSince: null } }); await log({ customerId: l.customerId, leadId: l._id, kind: "note", title: `${s.name} marked: no reply needed` }); return "Cleared"; });
