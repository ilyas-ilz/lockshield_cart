import "server-only";
import { ObjectId, type Filter } from "mongodb";
import { median, STAGES, type Role } from "@/core/crm";
import { normalizeTags, type ConsentState } from "@/core/crm-plus";
import { clampPage } from "@/core/paging";
import { toE164 } from "@/core/phone";
import type { Conversation, Lead, Order } from "../crm-types";
import { col } from "../db";
import type { Staff } from "../staff";
import { customers, leads, listStaff } from "./people";
export const PER = 30;
/** Cards read per Pipeline board column; the column footer links to the paged table for the rest. */
export const BOARD_COLUMN_LIMIT = 12;
export const mine = (s: Staff) => (s.own ? { ownerId: s.id } : {});
export const safeId = (s: string) => (/^[a-f0-9]{24}$/.test(s) ? new ObjectId(s) : null);
export const like = (q: string) => new RegExp(q.trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
export async function names() { return Object.fromEntries((await listStaff(true)).map((s) => [s.id, s.name])) as Record<string, string>; }
/** Matches a name, company or any part of a phone number. */
export const personFilter = (q: string) => { const r = like(q), digits = q.replace(/\D/g, ""), e = toE164(q); return { $or: [{ name: r }, { company: r }, ...(digits.length >= 4 ? [{ phone: e ?? new RegExp(digits.replace(/^0/, "")) }] : [])] }; };
export type LeadFilter = { q?: string; owner?: string; stage?: string; pipeline?: string; source?: string; from?: Date; to?: Date; waiting?: boolean; held?: boolean };
export const leadWhere = (f: LeadFilter, s: Staff) => ({ ...(f.q && personFilter(f.q)), ...(f.owner === "none" ? { ownerId: null } : f.owner && { ownerId: f.owner }), ...(f.stage && { stage: f.stage }), ...(f.pipeline && { pipelineStage: f.pipeline }), ...(f.source && { source: f.source }), ...(f.waiting && { waitingSince: { $ne: null } }), ...(f.held ? { "spam.held": true } : { "spam.held": { $ne: true } }), ...((f.from || f.to) && { createdAt: { ...(f.from && { $gte: f.from }), ...(f.to && { $lt: f.to }) } }), ...mine(s) }) as Record<string, unknown>;
export async function listLeads(f: LeadFilter, s: Staff, page: number, per = 25) { const w = leadWhere(f, s) as any, total = await leads().countDocuments(w), kept = clampPage(page, total, per), items = await leads().find(w).sort({ createdAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(); return { items, total, page: kept.page, per, pages: kept.pages }; }
/** Board columns. Extra display stages from Settings get their own columns; an open lead with one of those labels shows there instead of under its main stage, so nobody is counted twice. Won/Lost always stay under Won/Lost, and reports keep using the main stage. */
export async function board(f: LeadFilter, s: Staff, extraStages: string[] = []) {
  const extra = [...new Set(extraStages.map((x) => x.trim()).filter((x) => x && !(STAGES as readonly string[]).includes(x)))].slice(0, 12);
  const cols: { label: string; where: Record<string, unknown> }[] = [
    ...STAGES.map((stage) => ({ label: stage as string, where: { ...leadWhere({ ...f, stage, pipeline: undefined }, s), ...(extra.length && stage !== "Won" && stage !== "Lost" ? { pipelineStage: { $nin: extra } } : {}) } })),
    ...extra.map((label) => ({ label, where: { ...leadWhere({ ...f, stage: undefined, pipeline: undefined }, s), pipelineStage: label, stage: { $nin: ["Won", "Lost"] } } })),
  ];
  /* Counts for every column from one grouped pass over the shared filter (stage/pipeline
     removed, since each column sets its own), instead of a countDocuments per column
     re-running the same search regex. Column items still read 12 each, in parallel. */
  const extraSet = new Set(extra), grouped = await leads().aggregate<{ _id: { stage: string; pipelineStage: string | null }; n: number }>([{ $match: leadWhere({ ...f, stage: undefined, pipeline: undefined }, s) as any }, { $group: { _id: { stage: "$stage", pipelineStage: { $ifNull: ["$pipelineStage", null] } }, n: { $sum: 1 } } }]).toArray();
  const counts = new Map<string, number>();
  for (const g of grouped) {
    const label = g._id.pipelineStage && extraSet.has(g._id.pipelineStage) && g._id.stage !== "Won" && g._id.stage !== "Lost" ? g._id.pipelineStage : g._id.stage;
    counts.set(label, (counts.get(label) ?? 0) + g.n);
  }
  return Promise.all(cols.map(async (c) => { const items = await leads().find(c.where as any).sort(c.label === "New" || c.label === "Contacted" ? { waitingSince: -1, createdAt: -1, _id: -1 } : { updatedAt: -1, _id: -1 }).limit(BOARD_COLUMN_LIMIT).toArray(); return { stage: c.label, n: counts.get(c.label) ?? 0, items }; }));
}
/** Open pipeline money for the same filter the list shows: full deal value and the chance-weighted value, in fils. A closed-stage filter totals that stage instead. */
export async function pipelineTotals(f: LeadFilter, s: Staff) {
  const w = { ...leadWhere(f, s), ...(!f.stage && { stage: { $in: ["New", "Contacted", "Quoted"] } }) } as any;
  const [r] = await leads().aggregate<{ _id: null; n: number; totalFils: number; weightedFils: number }>([{ $match: w }, { $group: { _id: null, n: { $sum: 1 }, totalFils: { $sum: { $ifNull: ["$dealValueFils", 0] } }, weightedFils: { $sum: { $round: { $multiply: [{ $ifNull: ["$dealValueFils", 0] }, { $divide: [{ $min: [100, { $max: [0, { $ifNull: ["$probability", 0] }] }] }, 100] }] } } } } }]).toArray();
  return { n: r?.n ?? 0, totalFils: r?.totalFils ?? 0, weightedFils: r?.weightedFils ?? 0 };
}
export type Waiting = { key: string; name: string; text: string; since: Date; ownerId: string | null; href: string; chat: boolean; phone: string };
/** Order numbers for lead rows, keyed by order id, so a checkout lead can link straight to its order. */
export async function orderNos(rows: Pick<Lead, "orderId">[]): Promise<Record<string, string>> { const ids = [...new Map(rows.flatMap((r) => (r.orderId ? [[String(r.orderId), r.orderId] as const] : []))).values()]; if (!ids.length) return {}; const found = await col<any>("orders").find({ _id: { $in: ids } }, { projection: { no: 1 } }).toArray(); return Object.fromEntries(found.map((o) => [String(o._id), o.no as string])); }
/** Waiting leads that belong on the waiting list: no waiting WhatsApp chat of the same
    customer (indexed, so the lookup is one probe per lead), and
    not a priced checkout (the orders team owns those; a checkout still needing a price,
    or whose order cannot be found, stays so no genuine enquiry is hidden). Doing this in
    one pipeline replaces reading every waiting chat's phone into a giant $nin list. */
const keptWaitingLeads = (own: Record<string, unknown>) => [
  { $match: { waitingSince: { $ne: null }, stage: { $ne: "Lost" }, ...own } },
  { $lookup: { from: "conversations", let: { customer: "$customerId" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$customerId", "$$customer"] }, { $or: [{ $eq: [{ $type: "$waitingSince" }, "missing"] }, { $ne: ["$waitingSince", null] }] }] } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: "_chat" } },
  { $match: { _chat: { $eq: [] } } },
  { $lookup: { from: "orders", let: { orderId: "$orderId", source: "$source" }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ["$_id", "$$orderId"] }, { $eq: ["$$source", "checkout"] }, { $ne: ["$totals.needsQuote", true] }] } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: "_priced" } },
  { $match: { _priced: { $eq: [] } } },
] as any[];
const waitingRow = (x: Lead): Waiting => ({ key: "l" + x._id, name: x.company || x.name, text: x.summary, since: x.waitingSince!, ownerId: x.ownerId, href: `/admin/leads/${x._id}/`, chat: false, phone: x.phone });
/** Everyone who still needs an answer, for Home only: WhatsApp chats and website leads
    without a chat, longest wait first. Each row's chat flag must be labelled on screen;
    the WhatsApp chats page itself lists conversations only. */
export async function waitingList(s: Staff, limit = 100, only: { ownerId?: string | null } = {}): Promise<Waiting[]> {
  const own = { ...only, ...mine(s) } as any;
  const [all, found] = await Promise.all([
    col<any>("conversations").find({ waitingSince: { $ne: null }, ...own }, { projection: { name: 1, lastText: 1, waitingSince: 1, ownerId: 1, phone: 1 } }).sort({ waitingSince: 1, _id: 1 }).limit(limit).toArray(),
    leads().aggregate<Lead>([...keptWaitingLeads(own), { $sort: { waitingSince: 1, _id: 1 } }, { $limit: limit }, { $project: { _chat: 0, _priced: 0 } }]).toArray(),
  ]);
  return [...all.map((c) => ({ key: "c" + c._id, name: c.name, text: c.lastText, since: c.waitingSince, ownerId: c.ownerId, href: `/admin/inbox/${c._id}/`, chat: true, phone: c.phone })), ...found.map(waitingRow)].sort((a, b) => +new Date(a.since) - +new Date(b.since) || a.key.localeCompare(b.key)).slice(0, limit);
}
/** One page of the waiting list above, with the true total. Same people, same order and same priced-checkout rule as waitingList; each source only reads far enough to fill the page asked for, and the lead total/late/first-wait come from the same pipeline instead of loading every waiting lead. */
export async function waitingPage(s: Staff, only: { ownerId?: string | null }, page: number, per: number, lateBefore: Date) {
  const own = { ...only, ...mine(s) }, chats = col<Conversation>("conversations"), convW: Filter<Conversation> = { waitingSince: { $ne: null }, ...own };
  const [convTotal, convLate, convFirst, leadMeta] = await Promise.all([
    chats.countDocuments(convW),
    chats.countDocuments({ ...convW, waitingSince: { $lt: lateBefore } }),
    chats.find(convW, { projection: { waitingSince: 1 } }).sort({ waitingSince: 1, _id: 1 }).limit(1).toArray(),
    leads().aggregate<{ _id: null; n: number; late: number; first: Date | null }>([...keptWaitingLeads(own), { $group: { _id: null, n: { $sum: 1 }, late: { $sum: { $cond: [{ $lt: ["$waitingSince", lateBefore] }, 1, 0] } }, first: { $min: "$waitingSince" } } }]).toArray(),
  ]);
  const leadTotal = leadMeta[0]?.n ?? 0, total = convTotal + leadTotal, late = convLate + (leadMeta[0]?.late ?? 0);
  const firsts = [convFirst[0]?.waitingSince, leadMeta[0]?.first].filter((x): x is Date => !!x), keptPage = clampPage(page, total, per), need = keptPage.skip + per;
  const [convItems, leadItems] = await Promise.all([
    chats.find(convW, { projection: { name: 1, lastText: 1, waitingSince: 1, ownerId: 1, phone: 1 } }).sort({ waitingSince: 1, _id: 1 }).limit(need).toArray(),
    leads().aggregate<Lead>([...keptWaitingLeads(own), { $sort: { waitingSince: 1, _id: 1 } }, { $limit: need }, { $project: { _chat: 0, _priced: 0 } }]).toArray(),
  ]);
  const items = [...convItems.map((c): Waiting => ({ key: "c" + c._id, name: c.name, text: c.lastText, since: c.waitingSince!, ownerId: c.ownerId, href: `/admin/inbox/${c._id}/`, chat: true, phone: c.phone })), ...leadItems.map(waitingRow)].sort((a, b) => +new Date(a.since) - +new Date(b.since) || a.key.localeCompare(b.key)).slice(keptPage.skip, keptPage.skip + per);
  return { items, total, late, firstSince: firsts.length ? new Date(Math.min(...firsts.map((x) => +new Date(x)))) : null, page: keptPage.page, per, pages: keptPage.pages };
}
/** Exact waiting totals for Home, split so chats are never mixed up with website enquiries.
    chats matches the WhatsApp chats badge/list; website is waiting leads with no waiting
    chat for the same phone and not a priced checkout (the keptWaitingLeads rule above). */
export async function waitingTotals(s: Staff): Promise<{ chats: number; website: number; total: number }> {
  const own = mine(s);
  const [chats, leadMeta] = await Promise.all([
    col<Conversation>("conversations").countDocuments({ waitingSince: { $ne: null }, ...own }),
    leads().aggregate<{ _id: null; n: number }>([...keptWaitingLeads(own), { $group: { _id: null, n: { $sum: 1 } } }]).toArray(),
  ]);
  const website = leadMeta[0]?.n ?? 0;
  return { chats, website, total: chats + website };
}
export type Perf = { id: string; name: string; roles: Role[]; off: boolean; assigned: number; open: number; won: number; lost: number; rate: number | null; reply: number | null; waiting: number; tasksOpen: number; tasksLate: number };
/** Built from the same leads the list shows, so the totals always match it. Grouped in
    MongoDB by owner: only the reply minutes (needed for an exact median) come back per
    lead, and open tasks arrive as counts, not every task row. */
export async function performance(from: Date, to: Date): Promise<{ rows: Perf[]; unassigned: number; total: number }> {
  const now = new Date();
  const [staff, grouped, wait, open, taskCounts] = await Promise.all([
    listStaff(true),
    leads().aggregate<{ _id: string | null; assigned: number; won: number; lost: number; replies: number[] }>([
      { $match: { createdAt: { $gte: from, $lt: to } } },
      { $group: { _id: "$ownerId", assigned: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ["$stage", "Won"] }, 1, 0] } }, lost: { $sum: { $cond: [{ $eq: ["$stage", "Lost"] }, 1, 0] } }, replies: { $push: { $cond: [{ $in: [{ $type: "$firstReplyMin" }, ["int", "long", "double", "decimal"]] }, "$firstReplyMin", "$$REMOVE"] } } } },
    ]).toArray(),
    waitingCounts(),
    leads().aggregate<{ _id: string; n: number }>([{ $match: { ownerId: { $ne: null }, stage: { $in: ["New", "Contacted", "Quoted"] } } }, { $group: { _id: "$ownerId", n: { $sum: 1 } } }]).toArray(),
    col<any>("tasks").aggregate<{ _id: string; n: number; late: number }>([{ $match: { status: { $ne: "Done" } } }, { $group: { _id: "$assigneeId", n: { $sum: 1 }, late: { $sum: { $cond: [{ $and: [{ $ne: ["$dueAt", null] }, { $lt: ["$dueAt", now] }] }, 1, 0] } } } }]).toArray(),
  ]);
  const byOwner = new Map(grouped.map((g) => [g._id, g])), openBy = new Map(open.map((x) => [x._id, x.n])), tasksBy = new Map(taskCounts.map((x) => [x._id, x]));
  const rows = staff.map((s): Perf => { const a = byOwner.get(s.id), assigned = a?.assigned ?? 0, won = a?.won ?? 0, t = tasksBy.get(s.id); return { id: s.id, name: s.name, roles: s.roles, off: s.off, assigned, open: openBy.get(s.id) ?? 0, won, lost: a?.lost ?? 0, rate: assigned ? Math.round((won / assigned) * 100) : null, reply: median(a?.replies ?? []), waiting: wait[s.id] ?? 0, tasksOpen: t?.n ?? 0, tasksLate: t?.late ?? 0 }; }).filter((r, i) => r.assigned || r.open || r.tasksOpen || staff[i]!.active);
  return { rows, unassigned: byOwner.get(null)?.assigned ?? 0, total: grouped.reduce((sum, g) => sum + g.assigned, 0) };
}
/** Waiting counts by owner, exact at any size: grouped counts, not a capped waiting list. */
async function waitingCounts(): Promise<Record<string, number>> {
  const [chats, kept] = await Promise.all([
    col<Conversation>("conversations").aggregate<{ _id: string | null; n: number }>([{ $match: { waitingSince: { $ne: null }, ownerId: { $ne: null } } }, { $group: { _id: "$ownerId", n: { $sum: 1 } } }]).toArray(),
    leads().aggregate<{ _id: string | null; n: number }>([...keptWaitingLeads({ ownerId: { $ne: null } }), { $group: { _id: "$ownerId", n: { $sum: 1 } } }]).toArray(),
  ]);
  const out: Record<string, number> = {};
  for (const r of [...chats, ...kept]) if (r._id) out[r._id] = (out[r._id] ?? 0) + r.n;
  return out;
}
export const leadTitle = (l: Pick<Lead, "company" | "name">) => l.company || l.name;
export type CustomerFilter = { q?: string; tag?: string; emirate?: string; owner?: string; consent?: ConsentState | ""; company?: string };
/** The segment the customers list, export and broadcasts share: tags (all of them), emirate, owner, WhatsApp consent and company text. Own-only staff are narrowed last, so a filter can never widen what they see. */
export function customerWhere(f: CustomerFilter, s: Staff): Record<string, unknown> {
  const and: Record<string, unknown>[] = [], tags = normalizeTags(f.tag ?? "");
  if (f.q) and.push(personFilter(f.q));
  if (tags.length) and.push({ tags: { $all: tags } });
  if (f.emirate) and.push({ emirate: f.emirate });
  if (f.owner === "none") and.push({ ownerId: null }); else if (f.owner) and.push({ ownerId: f.owner });
  if (f.company) and.push({ company: like(f.company) });
  if (f.consent === "unknown") and.push({ $or: [{ "consent.whatsapp": "unknown" }, { consent: { $exists: false } }, { consent: null }] });
  else if (f.consent) and.push({ "consent.whatsapp": f.consent });
  return { ...(and.length ? { $and: and } : {}), ...mine(s) };
}
export async function listCustomers(f: string | CustomerFilter, s: Staff, page: number, per = 25) { const c = customers(), w = customerWhere(typeof f === "string" ? { q: f } : f, s) as any, total = await c.countDocuments(w), kept = clampPage(page, total, per), items = await c.find(w).sort({ lastContactAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(), n = await col<Order>("orders").aggregate<{ _id: ObjectId; n: number }>([{ $match: { customerId: { $in: items.map((x) => x._id) } } }, { $group: { _id: "$customerId", n: { $sum: 1 } } }]).toArray(); return { items, total, page: kept.page, per, pages: kept.pages, orders: Object.fromEntries(n.map((x) => [String(x._id), x.n])) as Record<string, number> }; }
/** Tags in use, for the filter list. Own-only staff only see tags on their own customers. */
export async function customerTags(s: Staff): Promise<string[]> { const t = await customers().distinct("tags", mine(s) as any); return (t as string[]).filter(Boolean).sort(); }
/** Deal money for one customer, split open/won/lost. Own-only staff only count their own leads. */
export async function customerDeals(customerId: ObjectId, s: Staff) {
  const rows = await leads().aggregate<{ _id: string; n: number; totalFils: number; weightedFils: number }>([{ $match: { customerId, ...mine(s) } }, { $group: { _id: "$stage", n: { $sum: 1 }, totalFils: { $sum: { $ifNull: ["$dealValueFils", 0] } }, weightedFils: { $sum: { $round: { $multiply: [{ $ifNull: ["$dealValueFils", 0] }, { $divide: [{ $min: [100, { $max: [0, { $ifNull: ["$probability", 0] }] }] }, 100] }] } } } } }]).toArray();
  const pick = (stages: string[]) => rows.filter((r) => stages.includes(r._id)).reduce((a, r) => ({ n: a.n + r.n, totalFils: a.totalFils + r.totalFils, weightedFils: a.weightedFils + r.weightedFils }), { n: 0, totalFils: 0, weightedFils: 0 });
  return { open: pick(["New", "Contacted", "Quoted"]), won: pick(["Won"]), lost: pick(["Lost"]) };
}
