"use server";
import { ObjectId } from "mongodb";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { has } from "@/core/access";
import { EMIRATES, STAGES } from "@/core/crm";
import { CONSENT, csvObjects, fieldKey, normalizeTags, type ConsentState } from "@/core/crm-plus";
import { fromDay, todayDubai } from "@/core/dates";
import { toFils } from "@/core/money";
import { toE164 } from "@/core/phone";
import { col } from "../db";
import { defaultSettings } from "../default-settings";
import type { Conversation, Customer } from "../crm-types";
import { assignLead } from "../repos/leads";
import { activities, customers, leads, listStaff, log, staffWith } from "../repos/people";
import { act, audit, Denied, requireRole, slow, type Result, type Staff } from "../staff";
import type { Settings } from "../types";

type P = Result | null;
type FieldDef = NonNullable<Settings["contactFields"]>[number];
const oid = (s: string) => { if (typeof s !== "string" || !/^[a-f0-9]{24}$/.test(s)) throw new Error("Record not found"); return new ObjectId(s); };
const str = (f: FormData, k: string, n = 2000) => String(f.get(k) ?? "").trim().slice(0, n);
const OPEN = ["New", "Contacted", "Quoted"] as const;
const RESERVED = new Set(["name", "phone", "company", "email", "emirate", "address", "tags", "consent", "owner", "owner_email", "trn", "id"]);

async function settings(): Promise<Settings> { return (await col<Settings>("settings").findOne({ _id: "site" })) ?? defaultSettings(); }
async function saveSettingsPart(s: Staff, part: Partial<Settings>, what: string) {
  await col<Settings>("settings").updateOne({ _id: "site" }, { $set: part, $setOnInsert: Object.fromEntries(Object.entries(defaultSettings()).filter(([k]) => k !== "_id" && !(k in part))) }, { upsert: true });
  await audit(s, what, "settings", part); updateTag("settings");
}
async function myCustomer(s: Staff, id: string) { const c = await customers().findOne({ _id: oid(id) }); if (!c) throw new Error("Customer not found"); if (s.own && c.ownerId !== s.id) throw new Denied(); return c; }
async function myLead(s: Staff, id: string) { const l = await leads().findOne({ _id: oid(id) }); if (!l) throw new Error("Enquiry not found"); if (s.own && l.ownerId !== s.id) throw new Denied(); return l; }

/** A real calendar day as Dubai date text. fromDay alone would roll 30 Feb into March. */
const realDay = (day: string) => { const d = fromDay(day, "12:00"); return d && d.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" }) === day ? d : null; };
/** One custom-field value, checked against its definition. Empty stays empty. */
function checkField(def: FieldDef, raw: string): string {
  const v = raw.trim().slice(0, 500); if (!v) return "";
  if (def.type === "number" && !/^-?\d+(\.\d+)?$/.test(v)) throw new Error(`${def.label} must be a number`);
  if (def.type === "date" && !realDay(v)) throw new Error(`${def.label} must be a real date`);
  if (def.type === "select" && !(def.options ?? []).includes(v)) throw new Error(`Choose one of the ${def.label} options`);
  return v;
}
const consentOf = (raw: string): ConsentState | null => {
  const v = raw.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!v || v === "unknown") return null;
  if (["opted-in", "opt-in", "optedin"].includes(v)) return "opted-in";
  if (["opted-out", "opt-out", "optedout"].includes(v)) return "opted-out";
  throw new Error("Consent must be opted-in, opted-out or empty");
};

/** Tags, WhatsApp consent and custom fields for one customer. Consent only moves when the choice really changes, so its source/date/by always mean the last real change. */
export const saveCustomerCrm = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders", "accounts"], async (s) => {
  const c = await myCustomer(s, id), set = await settings(), defs = set.contactFields ?? [];
  const tags = normalizeTags(str(f, "tags", 1000));
  const want = z.enum(CONSENT).parse(f.get("consent") ?? "unknown");
  const nowConsent = c.consent?.whatsapp ?? "unknown";
  if (want !== nowConsent && !has(s.roles, ["hr", "sales"])) throw new Denied();
  if (want !== nowConsent && c.consent?.source === "whatsapp-stop" && !has(s.roles, ["hr"])) throw new Error("This customer replied STOP. They can reply START to get messages again, or ask HR.");
  const custom: Record<string, string> = { ...(c.customFields ?? {}) };
  for (const d of defs) { const v = checkField(d, str(f, `cf_${d.key}`, 500)); if (v) custom[d.key] = v; else delete custom[d.key]; }
  const consent = want === nowConsent ? (c.consent ?? { whatsapp: want, source: "", at: null, by: null })
    : { whatsapp: want, source: str(f, "consentSource", 80) || "manual", at: new Date(), by: s.name };
  await customers().updateOne({ _id: c._id }, { $set: { tags, customFields: custom, consent } });
  await audit(s, "Edited customer tags/consent/fields", c.phone, { tags, consent: want, customFields: custom });
  if (want !== nowConsent) await log({ customerId: c._id, kind: "note", title: `${s.name} set WhatsApp consent to ${want}`, text: consent.source });
  return "Saved";
});

/** Bulk tag / assign / opt-out. The screen asks first (confirm=1); roles and own-only are checked again here, and one customer that is not yours stops the whole batch before anything changes. */
export const bulkCustomers = async (_: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const op = z.enum(["tag", "assign", "optout"]).parse(f.get("op"));
  if (op === "assign" && !has(s.roles, ["hr"])) throw new Denied();
  if ((op === "assign" || op === "optout") && str(f, "confirm") !== "1") throw new Error("Please confirm this first");
  const ids = [...new Set(f.getAll("ids").map((x) => String(x)))].slice(0, 200);
  if (!ids.length) throw new Error("Tick at least one customer first");
  const rows = await customers().find({ _id: { $in: ids.map(oid) } }).toArray();
  if (rows.length !== ids.length) throw new Error("Some customers are no longer there. Reload the page.");
  if (s.own && rows.some((c) => c.ownerId !== s.id)) throw new Denied();
  let done = 0, skipped = 0;
  const idsIn = { _id: { $in: rows.map((c) => c._id) } };
  if (op === "tag") {
    const tags = normalizeTags(str(f, "tag", 200)); if (!tags.length) throw new Error("Write a tag first");
    done = (await customers().updateMany(idsIn, { $addToSet: { tags: { $each: tags } } })).matchedCount;
    await audit(s, "Bulk tagged customers", `${done} customers`, { tags });
    return `Tag added to ${done} ${done === 1 ? "customer" : "customers"}`;
  }
  if (op === "optout") {
    const at = new Date();
    done = (await customers().updateMany(idsIn, { $set: { consent: { whatsapp: "opted-out" as const, source: "manual", at, by: s.name } } })).matchedCount;
    await activities().insertMany(rows.map((c) => ({ customerId: c._id, leadId: null, kind: "note" as const, title: `${s.name} set WhatsApp consent to opted-out`, text: "manual", by: null, at })) as any[]);
    await audit(s, "Bulk opted out customers", `${done} customers`);
    return `${done} ${done === 1 ? "customer" : "customers"} get no more group messages`;
  }
  const to = str(f, "staffId"), staff = await staffWith("sales", "hr", "admin"), who = staff.find((x) => x.id === to);
  if (!who) throw new Error("Choose who gets these customers");
  /* Open leads go through assignLead, so the customer, chat and any unhandled order follow
     the same way as a single assignment; they are read in one query, not one per customer. */
  const open = await leads().find({ customerId: { $in: rows.map((c) => c._id) }, stage: { $in: [...OPEN] } }, { projection: { _id: 1, ownerId: 1 } }).toArray();
  for (const l of open) { const r = await assignLead(String(l._id), to, s.name, l.ownerId, staff); if (!r.ok) skipped++; }
  await customers().updateMany(idsIn, { $set: { ownerId: to } });
  await col<Conversation>("conversations").updateMany({ customerId: { $in: rows.map((c) => c._id) } }, { $set: { ownerId: to } });
  done = rows.length;
  await audit(s, "Bulk assigned customers", `${done} customers`, { to, skipped });
  return `${done} ${done === 1 ? "customer" : "customers"} given to ${who.name}${skipped ? `. ${skipped} open ${skipped === 1 ? "enquiry was" : "enquiries were"} already moved by someone else.` : ""}`;
});

/* ---------- CSV import ---------- */
export type ImportPreview = { ok: true; create: number; update: number; skip: number; error: number; errors: { row: number; message: string }[] } | { ok: false; error: string };
type Plan = { row: number; phone: string; existing: Customer | null; set: Partial<Customer>; tags: string[]; custom: Record<string, string>; consent: ConsentState | null; ownerId: string | null; changed: boolean };

async function planImport(s: Staff, csv: string): Promise<{ plans: Plan[]; errors: { row: number; message: string }[]; total: number }> {
  if (csv.length > 1_000_000) throw new Error("That file is too big. Import at most 2,000 rows at a time.");
  const { headers, rows } = csvObjects(csv);
  if (!headers.includes("phone")) throw new Error("The first line must name the columns, including phone. Columns: name, phone, company, email, emirate, address, tags, consent, owner_email, plus any custom field key.");
  if (rows.length > 2000) throw new Error("Import at most 2,000 rows at a time");
  const defs = (await settings()).contactFields ?? [], staff = await listStaff(), canOwn = has(s.roles, ["hr"]);
  const byEmail = new Map(staff.filter((x) => x.active && x.roles.some((r) => ["sales", "hr", "admin"].includes(r))).map((x) => [x.email.toLowerCase(), x]));
  const phones = [...new Set(rows.map((r) => toE164(r.phone ?? "")).filter((x): x is string => !!x))], headerSet = new Set(headers);
  const found = phones.length ? await customers().find({ $or: [{ phone: { $in: phones } }, { mergedPhones: { $in: phones } }] }, { projection: { phone: 1, mergedPhones: 1, name: 1, company: 1, email: 1, emirate: 1, address: 1, tags: 1, customFields: 1, consent: 1, ownerId: 1 } }).toArray() : [];
  const byPhone = new Map<string, Customer>(); for (const c of found) { byPhone.set(c.phone, c); for (const p of c.mergedPhones) byPhone.set(p, c); }
  const plans: Plan[] = [], errors: { row: number; message: string }[] = [], seen = new Set<string>();
  rows.forEach((r, i) => {
    const row = i + 2;
    try {
      const phone = toE164(r.phone ?? ""); if (!phone) throw new Error("Phone number looks wrong");
      if (seen.has(phone)) { plans.push({ row, phone, existing: byPhone.get(phone) ?? null, set: {}, tags: [], custom: {}, consent: null, ownerId: null, changed: false }); return; }
      seen.add(phone);
      const existing = byPhone.get(phone) ?? null, name = (r.name ?? "").slice(0, 100);
      if (!existing && name.length < 2) throw new Error("A new customer needs a name");
      const email = (r.email ?? "").slice(0, 160);
      if (email && !z.email().safeParse(email).success) throw new Error("Email address looks wrong");
      const emirateRaw = (r.emirate ?? "").trim(), emirate = EMIRATES.find((e) => e.toLowerCase() === emirateRaw.toLowerCase()) ?? "";
      if (emirateRaw && !emirate) throw new Error(`Emirate must be one of: ${EMIRATES.join(", ")}`);
      const consent = consentOf(r.consent ?? "");
      /* An old export still says "opted-in" for someone who has replied STOP since. A file never overrules that. */
      if (consent === "opted-in" && existing?.consent?.whatsapp === "opted-out") throw new Error("This customer opted out of WhatsApp messages. Leave the consent cell empty for them.");
      const ownerEmail = (r.owner_email || r.owner || "").trim().toLowerCase();
      let ownerId: string | null = null;
      if (ownerEmail && canOwn) { const w = byEmail.get(ownerEmail); if (!w) throw new Error(`No active sales/HR staff member has the email ${ownerEmail}`); ownerId = w.id; }
      const custom: Record<string, string> = {};
      for (const d of defs) if (headerSet.has(d.key) && (r[d.key] ?? "").trim()) custom[d.key] = checkField(d, r[d.key]!);
      const tags = normalizeTags(r.tags ?? "");
      /* A blank cell never wipes a saved value; a filled cell updates it. Tags only ever join. */
      const want: Record<string, string> = { name, company: (r.company ?? "").slice(0, 120), email, emirate, address: (r.address ?? "").slice(0, 300) };
      const set: Partial<Customer> = {};
      for (const [k, v] of Object.entries(want)) if (v && (!existing || (existing as unknown as Record<string, string>)[k] !== v)) (set as Record<string, string>)[k] = v;
      const changed = !existing || Object.keys(set).length > 0 || tags.some((t) => !(existing.tags ?? []).includes(t))
        || Object.entries(custom).some(([k, v]) => (existing.customFields ?? {})[k] !== v)
        || (consent !== null && consent !== (existing.consent?.whatsapp ?? "unknown"))
        || (ownerId !== null && ownerId !== existing.ownerId);
      if (existing && s.own && existing.ownerId !== s.id) throw new Error("This customer belongs to someone else");
      plans.push({ row, phone, existing, set, tags, custom, consent, ownerId, changed });
    } catch (e) { errors.push({ row, message: e instanceof Error ? e.message : "This row looks wrong" }); }
  });
  return { plans, errors, total: rows.length };
}
const counts = (p: Awaited<ReturnType<typeof planImport>>) => {
  let create = 0, update = 0, skip = 0;
  for (const x of p.plans) if (!x.existing) create++; else if (x.changed) update++; else skip++;
  return { create, update, skip, error: p.errors.length, errors: p.errors.slice(0, 20) };
};
/** Preview only: reads the file and the matching customers, changes nothing. */
export async function previewCustomerImport(f: FormData): Promise<ImportPreview> {
  try {
    const s = await requireRole("hr", "sales"); await slow("import", 30, 60, s);
    return { ok: true, ...counts(await planImport(s, str(f, "csv", 1_000_001))) };
  } catch (e) { return { ok: false, error: e instanceof Denied || (e instanceof Error && e.constructor === Error) ? e.message : "That file could not be read" }; }
}
/** Apply re-checks every row against the database as it is now, so importing the same file twice creates nothing the second time. */
export async function applyCustomerImport(f: FormData): Promise<ImportPreview & { msg?: string }> {
  try {
    const s = await requireRole("hr", "sales"); await slow("import", 30, 60, s);
    if (str(f, "confirm") !== "1") throw new Error("Preview the file and confirm first");
    const p = await planImport(s, str(f, "csv", 1_000_001)), now = new Date();
    /* One ordered bulkWrite for every create/update instead of two round trips per row
       (up to 2,000 rows). Owner moves still go through assignLead below, with the open
       leads read in one query and the staff list fetched once. */
    const ops: any[] = [], created: Customer[] = [], ownerMoves: { customerId: Customer["_id"]; ownerId: string }[] = [];
    for (const x of p.plans) {
      if (!x.existing) {
        const c: Customer = { _id: new ObjectId(), phone: x.phone, name: x.set.name ?? "", email: x.set.email ?? "", company: x.set.company ?? "", trn: "", emirate: x.set.emirate ?? "", address: x.set.address ?? "", ownerId: x.ownerId ?? (s.own ? s.id : null), mergedPhones: [], createdAt: now, lastContactAt: now, tags: x.tags, customFields: x.custom, ...(x.consent ? { consent: { whatsapp: x.consent, source: "CSV import", at: now, by: s.name } } : {}) };
        created.push(c); ops.push({ insertOne: { document: c } });
      } else if (x.changed) {
        const c = x.existing, set: Partial<Customer> = { ...x.set };
        if (x.tags.length) set.tags = normalizeTags([...(c.tags ?? []), ...x.tags]);
        if (Object.keys(x.custom).length) set.customFields = { ...(c.customFields ?? {}), ...x.custom };
        if (x.consent && x.consent !== (c.consent?.whatsapp ?? "unknown")) set.consent = { whatsapp: x.consent, source: "CSV import", at: now, by: s.name };
        if (x.ownerId && x.ownerId !== c.ownerId) { set.ownerId = x.ownerId; ownerMoves.push({ customerId: c._id, ownerId: x.ownerId }); }
        if (Object.keys(set).length) ops.push({ updateOne: { filter: { _id: c._id }, update: { $set: set } } });
      }
    }
    if (ops.length) await customers().bulkWrite(ops, { ordered: true });
    if (created.length) await activities().insertMany(created.map((c) => ({ customerId: c._id, leadId: null, kind: "note" as const, title: `${s.name} added this customer from a file`, text: "", by: null, at: now })) as any[]);
    if (ownerMoves.length) {
      const staff = await staffWith("sales", "hr", "admin");
      const open = await leads().find({ customerId: { $in: ownerMoves.map((m) => m.customerId) }, stage: { $in: [...OPEN] } }, { projection: { _id: 1, ownerId: 1, customerId: 1 } }).toArray();
      const target = new Map(ownerMoves.map((m) => [String(m.customerId), m.ownerId]));
      for (const l of open) await assignLead(String(l._id), target.get(String(l.customerId))!, s.name, l.ownerId, staff);
      const chatsByOwner = new Map<string, Customer["_id"][]>();
      for (const m of ownerMoves) chatsByOwner.set(m.ownerId, [...(chatsByOwner.get(m.ownerId) ?? []), m.customerId]);
      for (const [ownerId, customerIds] of chatsByOwner) await col<Conversation>("conversations").updateMany({ customerId: { $in: customerIds } }, { $set: { ownerId } });
    }
    const c = counts(p);
    await audit(s, "Added customers from a file", `${c.create} new, ${c.update} updated, ${c.skip} skipped, ${c.error} errors`);
    revalidatePath("/admin", "layout");
    return { ok: true, ...c, msg: `Imported: ${c.create} new, ${c.update} updated, ${c.skip} already up to date${c.error ? `, ${c.error} rows had errors and were left out` : ""}` };
  } catch (e) { return { ok: false, error: e instanceof Denied || (e instanceof Error && e.constructor === Error) ? e.message : "The import did not finish. Preview again before retrying." }; }
}

/* ---------- Admin definitions: custom fields + pipeline stages ---------- */
export const saveContactField = async (_: P, f: FormData) => act(["admin"], async (s) => {
  const set = await settings(), defs = [...(set.contactFields ?? [])];
  const label = str(f, "label", 60); if (label.length < 2) throw new Error("Give the field a name");
  const type = z.enum(["text", "number", "date", "select"]).parse(f.get("type"));
  const options = type === "select" ? [...new Set(str(f, "options", 1000).split(/[,\n]/).map((x) => x.trim().slice(0, 60)).filter(Boolean))].slice(0, 50) : undefined;
  if (type === "select" && !options!.length) throw new Error("Write the choices, separated by commas");
  const original = str(f, "originalKey", 40), key = original || fieldKey(label);
  if (!key || RESERVED.has(key)) throw new Error("That name clashes with a built-in column. Use a different name.");
  const at = defs.findIndex((d) => d.key === key);
  if (at < 0 && defs.length >= 20) throw new Error("At most 20 custom fields");
  const def: FieldDef = { key, label, type, ...(options ? { options } : {}) };
  if (at >= 0) defs[at] = def; else defs.push(def);
  await saveSettingsPart(s, { contactFields: defs }, at >= 0 ? "Changed a customer field" : "Added a customer field");
  return at >= 0 ? "Field saved" : `Field added. In Excel lists its column is called ${key}.`;
});
export const deleteContactField = async (_: P, f: FormData) => act(["admin"], async (s) => {
  const key = str(f, "key", 40), set = await settings(), defs = (set.contactFields ?? []).filter((d) => d.key !== key);
  if (defs.length === (set.contactFields ?? []).length) throw new Error("That field is already gone");
  await saveSettingsPart(s, { contactFields: defs }, "Removed a customer field");
  await customers().updateMany({ [`customFields.${key}`]: { $exists: true } }, { $unset: { [`customFields.${key}`]: "" } });
  return "Field removed from every customer";
});
export const saveCrmStages = async (_: P, f: FormData) => act(["admin"], async (s) => {
  const seen = new Set<string>(), stages: string[] = [];
  for (const line of str(f, "stages", 2000).split("\n")) {
    const label = line.trim().slice(0, 40), low = label.toLowerCase();
    if (!label || seen.has(low)) continue;
    if ((STAGES as readonly string[]).some((x) => x.toLowerCase() === low)) throw new Error(`"${label}" is already a main stage. Extra stages need their own names.`);
    seen.add(low); stages.push(label);
  }
  if (stages.length > 12) throw new Error("At most 12 extra stages");
  await saveSettingsPart(s, { crmStages: stages }, "Changed pipeline stages");
  return stages.length ? "Extra stages saved. Reports still use New, Contacted, Quoted, Won and Lost." : "Extra stages removed";
});

/** Deal value, chance, expected close and the display stage. The main stage is untouched here, so reports and the Lost order-cancel rule keep their meaning. */
export const saveDeal = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const l = await myLead(s, id), set = await settings();
  const valueText = str(f, "dealValue", 40), dealValueFils = valueText ? toFils(valueText) : null;
  if (valueText && dealValueFils === null) throw new Error("Enter the deal value as an amount, such as 12500 or 12500.50");
  const probText = str(f, "probability", 10);
  let probability: number | null = null;
  if (probText) { const n = Number(probText); if (!Number.isInteger(n) || n < 0 || n > 100) throw new Error("Chance must be a whole number from 0 to 100"); probability = n; }
  const day = str(f, "expectedClose", 10), expectedCloseAt = day ? realDay(day) : null;
  if (day && !expectedCloseAt) throw new Error("Choose a real expected close date");
  if (day && (OPEN as readonly string[]).includes(l.stage) && day < todayDubai()) throw new Error("Expected close cannot be in the past for an open enquiry. Clear it or pick a future date.");
  const stageText = str(f, "pipelineStage", 40);
  const pipelineStage = !stageText ? null
    : (STAGES as readonly string[]).find((x) => x.toLowerCase() === stageText.toLowerCase())
      ?? (set.crmStages ?? []).find((x) => x.toLowerCase() === stageText.toLowerCase())
      ?? (() => { throw new Error("Choose a stage from the list. Add extra stages in Settings first."); })();
  await leads().updateOne({ _id: l._id }, { $set: { dealValueFils, probability, expectedCloseAt, pipelineStage, updatedAt: new Date() } });
  await audit(s, "Edited deal", id, { dealValueFils, probability, expectedCloseAt, pipelineStage });
  return "Deal saved";
});
