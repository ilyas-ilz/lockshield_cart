import { ObjectId, type ClientSession } from "mongodb";
import { SOURCES, shareFairly, type Source } from "@/core/crm";
import type { Attribution } from "@/core/attribution";
import type { SpamInfo } from "@/core/spam";
import type { Contact, Lead } from "../crm-types";
import { col, inTransaction } from "../db";
import { later } from "../later";
import { customers, leads, log, notify, staffWith, upsertCustomer } from "./people";
import type { Settings } from "../types";

export type NewLead = { contact: Partial<Contact> & { name: string; phone: string }; source: Source; summary: string; message?: string; attribution?: Attribution; orderId?: ObjectId; fileKey?: string | null; fileName?: string | null; at?: Date; key?: string; /** Already belongs to this person, so it is never shared out or announced as unassigned. */ keepFor?: { id: string; by: string }; spam?: SpamInfo };
export async function insertLead(i: NewLead, session?: ClientSession): Promise<Lead> {
  const now = i.at ?? new Date(), c = await upsertCustomer(i.contact, session), _id = new ObjectId();
  const lead: Lead = { _id, customerId: c._id, name: i.contact.name, company: i.contact.company || c.company, phone: c.phone, source: i.source, summary: i.summary.slice(0, 200), message: (i.message ?? "").slice(0, 4000), stage: "New", ownerId: null, assignedAt: null, waitingSince: i.spam?.held ? null : now, firstReplyMin: null, lostReason: null, followUpAt: null, orderId: i.orderId ?? null, fileKey: i.fileKey ?? null, fileName: i.fileName ?? null, attribution: i.attribution ?? {}, returned: 0, createdAt: now, updatedAt: now, ...(i.key ? { key: i.key } : {}), ...(i.spam ? { spam: i.spam } : {}) };
  await leads().insertOne(lead, { session });
  await log({ customerId: c._id, leadId: _id, kind: i.orderId ? "order" : "enquiry", title: i.orderId ? "Order placed on the website" : `${SOURCES[i.source]}: new enquiry`, text: [lead.summary, lead.message].filter(Boolean).join("\n"), at: now }, session);
  return lead;
}
/** Saves the lead first, then tells HR. A failed alert never loses the lead. */
export async function createLead(i: NewLead): Promise<{ leadId: string; lead: Lead; repeat: boolean }> {
  if (i.key) { const old = await leads().findOne({ key: i.key }); if (old) return { leadId: String(old._id), lead: old, repeat: true }; }
  const existed = await customers().findOne({ $or: [{ phone: i.contact.phone }, { mergedPhones: i.contact.phone }] }, { projection: { _id: 1 } });
  let lead: Lead;
  try { lead = await inTransaction((s) => insertLead(i, s)); }
  catch (e) { if (i.key && (e as { code?: number }).code === 11000) { const old = await leads().findOne({ key: i.key }); if (old) return { leadId: String(old._id), lead: old, repeat: true }; } throw e; } if (lead.spam?.held) { /* quarantined: no announce/share/automation/email until staff release */ } else if (i.keepFor) await assignLead(String(lead._id), i.keepFor.id, i.keepFor.by, null); else await announce(lead);
  /* Dynamic import avoids a leads <-> automations cycle. WhatsApp-made leads fire from
     saveIncoming instead, because they use insertLead directly inside its transaction. */
  if (!lead.spam?.held) later("Automation failed", async () => {
    const { runAutomations } = await import("./automations");
    if (!existed) await runAutomations({ trigger: "new-contact", eventId: `customer:${lead.customerId}`, customerId: String(lead.customerId), source: i.source });
    await runAutomations({ trigger: "new-lead", eventId: `lead:${lead._id}`, leadId: String(lead._id), customerId: String(lead.customerId), source: i.source });
  });
  return { leadId: String(lead._id), lead, repeat: false };
}
export async function announce(lead: Lead) {
  if (lead.spam?.held) return;
  try {
    const s = await col<Settings>("settings").findOne({ _id: "site" });
    if (s?.autoShare) { const r = await shareLeads([String(lead._id)], "Automatic sharing"); if (r) return; }
    await notify((await staffWith("hr", "admin")).map((x) => x.id), `New enquiry: ${lead.name}, ${lead.summary}`.slice(0, 140), "/admin/lead-desk/", `lead:${lead._id}`);
  } catch (e) { console.error("Lead alert failed", (e as Error).message); }
}
export const openCount = async (ids: string[]) => { const r = await leads().aggregate<{ _id: string; n: number }>([{ $match: { ownerId: { $in: ids }, stage: { $in: ["New", "Contacted", "Quoted"] } } }, { $group: { _id: "$ownerId", n: { $sum: 1 } } }]).toArray(), byId = new Map(r.map((x) => [x._id, x.n])); return Object.fromEntries(ids.map((i) => [i, byId.get(i) ?? 0])) as Record<string, number>; };

/** `expect` is the owner the person saw on screen. If someone was faster, nothing changes and the real owner is returned. */
export async function assignLead(leadId: string, staffId: string, by: string, expect: string | null, knownStaff?: Awaited<ReturnType<typeof staffWith>>): Promise<{ ok: true } | { ok: false; owner: string }> {
  const all = knownStaff ?? await staffWith("sales", "hr", "admin"), who = all.find((s) => s.id === staffId); if (!who) throw new Error("This person cannot receive enquiries");
  const now = new Date(), old = await leads().findOneAndUpdate({ _id: new ObjectId(leadId), ownerId: expect }, { $set: { ownerId: staffId, assignedAt: now, updatedAt: now } }, { returnDocument: "before" });
  if (!old) { const l = await leads().findOne({ _id: new ObjectId(leadId) }); if (!l) throw new Error("Enquiry not found"); return { ok: false, owner: all.find((s) => s.id === l.ownerId)?.name ?? "someone else" }; }
  await customers().updateOne({ _id: old.customerId }, { $set: { ownerId: staffId } });
  await col<any>("conversations").updateMany({ customerId: old.customerId }, { $set: { ownerId: staffId } });
  /* A checkout lead's order follows its owner, unless the orders team already has a handler. Direct collection access avoids a circular import with repos/orders. */
  if (old.orderId) await col<any>("orders").updateOne({ _id: old.orderId, handlerId: null }, { $set: { handlerId: staffId, updatedAt: now } });
  await log({ customerId: old.customerId, leadId: old._id, kind: "assign", title: `${by} gave this enquiry to ${who.name}` });
  await notify([staffId], `You have a new enquiry: ${old.name}`, `/admin/leads/${leadId}/`);
  return { ok: true };
}
/** Sales staff keep a lead they add only when the customer is new or already theirs. Otherwise HR decides, so typing a phone number never moves someone else's customer. */
export const mayKeep = (before: { ownerId: string | null } | null, staffId: string) => !before || before.ownerId === staffId;
/** Shares leads by open workload, skipping people who are off. A returning customer stays with the person who knows them. Returns how many were given out. */
export async function shareLeads(ids: string[] | null, by: string) {
  const allStaff = await staffWith("sales", "hr", "admin"), people = allStaff.filter((s) => s.roles.includes("sales") && !s.off); if (!people.length) return 0;
  /* Same stages the lead desk lists, so "Share all" shares everything the desk shows. */
  const list = [...new Set(ids ?? (await leads().find({ ownerId: null, stage: { $in: ["New", "Contacted", "Quoted"] }, "spam.held": { $ne: true } }, { projection: { _id: 1 } }).sort({ createdAt: 1 }).toArray()).map((l) => String(l._id)))];
  const rows = await leads().find({ _id: { $in: list.map((l) => new ObjectId(l)) } }, { projection: { customerId: 1, lastOwnerId: 1 } }).toArray(), owned = await customers().find({ _id: { $in: [...new Map(rows.map((r) => [String(r.customerId), r.customerId])).values()] }, ownerId: { $in: people.map((p) => p.id) } }, { projection: { ownerId: 1 } }).toArray();
  const ownerByCustomer = new Map(owned.map((c) => [String(c._id), c.ownerId])), known: Record<string, string> = {}, knownCount = new Map<string, number>();
  for (const r of rows) { const ownerId = ownerByCustomer.get(String(r.customerId)); /* A lead that came back unanswered goes to somebody else. */ if (ownerId && ownerId !== r.lastOwnerId) { known[String(r._id)] = ownerId; knownCount.set(ownerId, (knownCount.get(ownerId) ?? 0) + 1); } }
  const open = await openCount(people.map((p) => p.id)), load = people.map((p) => ({ id: p.id, open: open[p.id]! + (knownCount.get(p.id) ?? 0) })), missed = new Map(rows.flatMap((r) => (r.lastOwnerId ? [[String(r._id), r.lastOwnerId] as const] : []))), plan: Record<string, string> = { ...known }; let n = 0;
  for (const l of list) if (!known[l]) { const others = load.filter((p) => p.id !== missed.get(l)), to = shareFairly([l], others.length ? others : load)[l]!; plan[l] = to; load.find((p) => p.id === to)!.open++; }
  for (const [l, s] of Object.entries(plan)) if ((await assignLead(l, s, by, null, allStaff)).ok) n++;
  return n;
}
/** Leads nobody answered in time go back to the desk. */
export async function returnSilentLeads(minutes: number, now = new Date(), passed = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60_000) {
  const late = await leads().find({ ownerId: { $ne: null }, stage: "New", waitingSince: { $ne: null }, assignedAt: { $lt: new Date(now.getTime() - minutes * 60_000) } }, { projection: { customerId: 1, ownerId: 1, assignedAt: 1, name: 1 } }).toArray(), hrIds = late.length ? (await staffWith("hr", "admin")).map((s) => s.id) : []; let n = 0;
  for (const l of late) {
    if (passed(l.assignedAt!, now) < minutes) continue;
    const r = await leads().updateOne({ _id: l._id, ownerId: l.ownerId, assignedAt: l.assignedAt }, { $set: { ownerId: null, assignedAt: null, lastOwnerId: l.ownerId, updatedAt: now }, $inc: { returned: 1 } }); if (!r.modifiedCount) continue;
    n++; await log({ customerId: l.customerId, leadId: l._id, kind: "assign", title: "Waiting for a new owner", text: `No reply within ${minutes} minutes` });
    await notify(hrIds, `${l.name} needs a new owner`, "/admin/lead-desk/", `return:${l._id}:${l.assignedAt!.getTime()}`);
  }
  return n;
}
/** Staff answered. Records the reply time once and moves a new lead forward. */
export async function markReplied(leadId: ObjectId, by: string, how: string) {
  const l = await leads().findOne({ _id: leadId }); if (!l) throw new Error("Enquiry not found"); const now = new Date();
  await leads().updateOne({ _id: leadId }, { $set: { waitingSince: null, updatedAt: now, ...(l.stage === "New" && { stage: "Contacted" as const }), ...(l.firstReplyMin === null && { firstReplyMin: Math.round((now.getTime() - (l.waitingSince ?? l.createdAt).getTime()) / 60_000) }) } });
  await customers().updateOne({ _id: l.customerId }, { $set: { lastContactAt: now } });
  await log({ customerId: l.customerId, leadId, kind: "message-out", title: `${by} replied`, text: how });
}

/** Staff release a quarantined lead: it joins the normal desk/announce flow once. */
export async function releaseLeadSpam(leadId: string, by: string) {
  const now = new Date(), lead = await leads().findOneAndUpdate({ _id: new ObjectId(leadId), "spam.held": true }, { $set: { "spam.held": false, waitingSince: now, updatedAt: now } }, { returnDocument: "after" });
  if (!lead) return null;
  await log({ customerId: lead.customerId, leadId: lead._id, kind: "note", title: `Possible-spam hold released by ${by}`, text: lead.spam?.reasons.join(", ") ?? "" });
  await announce(lead); return lead;
}
export async function markLeadSpam(leadId: string, by: string) {
  const lead = await leads().findOneAndUpdate({ _id: new ObjectId(leadId) }, { $set: { stage: "Lost", lostReason: "Not a real enquiry", waitingSince: null, followUpAt: null, "spam.held": false, updatedAt: new Date() } }, { returnDocument: "after" });
  if (lead) await log({ customerId: lead.customerId, leadId: lead._id, kind: "stage", title: `Marked as spam by ${by}` });
  return lead;
}
