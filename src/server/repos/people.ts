import type { ClientSession, ObjectId } from "mongodb";
import { col } from "../db";
import type { Activity, Contact, Customer, Lead, Notice } from "../crm-types";
import type { Role } from "@/core/crm";
export const customers = () => col<Customer>("customers"), leads = () => col<Lead>("leads"), activities = () => col<Activity>("activities");
export type StaffRow = { id: string; name: string; email: string; roles: Role[]; active: boolean; off: boolean };
/** Staff accounts live in Better Auth's "user" collection. */
export async function listStaff(all = false): Promise<StaffRow[]> {
  const l = await col<any>("user").find(all ? {} : { active: { $ne: false } }, { projection: { name: 1, email: 1, roles: 1, active: 1, off: 1 } }).sort({ name: 1 }).toArray();
  return l.map((u) => ({ id: String(u._id), name: u.name, email: u.email, roles: u.roles ?? [], active: u.active !== false, off: !!u.off }));
}
export const staffWith = async (...roles: Role[]) => (await listStaff()).filter((s) => s.roles.some((r) => roles.includes(r)));
/** One customer per phone number. New details fill empty fields and never wipe old ones. */
export async function upsertCustomer(c: Partial<Contact> & { name: string; phone: string }, session?: ClientSession): Promise<Customer> {
  const now = new Date(), old = await customers().findOne({ $or: [{ phone: c.phone }, { mergedPhones: c.phone }] }, { session });
  if (old) {
    const set: Record<string, unknown> = { lastContactAt: now };
    for (const k of ["email", "company", "trn", "emirate", "address"] as const) if (c[k] && !old[k]) set[k] = c[k];
    if (c.name && (!old.name || old.name === old.phone)) set.name = c.name;
    /* Anyone can type a phone number, so staff see what a new request added before they put it on an invoice. */
    const added = ([["email", "Email"], ["company", "Company"], ["trn", "TRN"], ["address", "Address"]] as const).flatMap(([k, l]) => (set[k] ? [`${l}: ${set[k]}`] : []));
    if (added.length) await log({ customerId: old._id, kind: "note", title: "A new request filled in missing details", text: `${added.join("\n")}\nCheck them with the customer before you invoice.`, at: now }, session);
    return (await customers().findOneAndUpdate({ _id: old._id }, { $set: set }, { session, returnDocument: "after" }))!;
  }
  return (await customers().findOneAndUpdate({ phone: c.phone }, { $set: { lastContactAt: now }, $setOnInsert: { name: c.name, email: c.email ?? "", company: c.company ?? "", trn: c.trn ?? "", emirate: c.emirate ?? "", address: c.address ?? "", ownerId: null, mergedPhones: [], createdAt: now } }, { upsert: true, session, returnDocument: "after" }))!;
}
export const log = (a: { customerId: ObjectId; leadId?: ObjectId | null; kind: Activity["kind"]; title: string; text?: string; by?: string | null; at?: Date }, session?: ClientSession) => activities().insertOne({ customerId: a.customerId, leadId: a.leadId ?? null, kind: a.kind, title: a.title, text: a.text ?? "", by: a.by ?? null, at: a.at ?? new Date() } as any, { session });
/** `key` makes a notice unique, so a repeated job never alerts twice. */
export async function notify(staffIds: string[], text: string, href: string, key?: string) {
  const at = new Date();
  await Promise.all([...new Set(staffIds)].map((staffId) => key ? col<Notice>("notices").updateOne({ key: `${key}:${staffId}` }, { $setOnInsert: { staffId, text, href, at, readAt: null } }, { upsert: true }) : col<Notice>("notices").insertOne({ staffId, text, href, at, readAt: null } as any)));
}
