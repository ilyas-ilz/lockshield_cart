import "server-only";
import { ORDER_STATUS, SOURCES, STAGES, median, type Source } from "@/core/crm";
import { daysOf, fillDays, month, periodFor, shiftMonth, type RangeKey } from "@/core/dates";
import { cameFrom } from "@/core/attribution";
import { clampPage } from "@/core/paging";
import type { Broadcast, Conversation, Message } from "../crm-types";
import { col } from "../db";
import { like } from "./crm";
import { invoices } from "./invoices";
import { orders } from "./orders";
import { leads } from "./people";
export const invoiceTabs = ["All", "Draft", "Unpaid", "Overdue", "Paid", "Credited"] as const;
const paidSum = { $sum: "$payments.amountFils" }, open = { status: "Issued", creditOf: null, $expr: { $lt: [paidSum, "$totalFils"] } };
export async function listInvoices(show: (typeof invoiceTabs)[number], q: string, page: number, per = 25) {
  const now = new Date(), tab = ({ All: {}, Draft: { status: "Draft" }, Unpaid: open, Overdue: { ...open, dueAt: { $lt: now } }, Paid: { status: "Issued", creditOf: null, $expr: { $gte: [paidSum, "$totalFils"] } }, Credited: { $or: [{ status: "Credited" }, { creditOf: { $ne: null } }] } } as Record<string, object>)[show]!, find = q ? { $or: [{ no: like(q) }, { officialNo: like(q) }, { "buyer.name": like(q) }] } : {}, w = (q && show === "Credited" ? { $and: [find, tab] } : { ...find, ...tab }) as any;
  const [total, owed] = await Promise.all([invoices().countDocuments(w), openInvoices()]), kept = clampPage(page, total, per), items = await invoices().find(w).sort({ createdAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray();
  return { items, total, page: kept.page, per, pages: kept.pages, ...owed };
}
/** Priced orders that nobody has invoiced yet, oldest first. */
export async function ordersToInvoice() { const done = await invoices().distinct("orderId", { orderId: { $ne: null }, status: { $ne: "Credited" }, creditOf: null } as any); return orders().find({ status: { $in: ["Confirmed", "Preparing", "Delivered"] }, "totals.needsQuote": false, _id: { $nin: done } } as any, { projection: { no: 1, status: 1, contact: 1, totals: 1, createdAt: 1 } }).sort({ createdAt: 1 }).limit(8).toArray(); }
/** Summed in Mongo: only the three totals cross the wire, however many invoices are open. */
export async function openInvoices() { const left = { $subtract: ["$totalFils", paidSum] }, [r] = await invoices().aggregate<{ open: number; late: number; n: number }>([{ $match: open as any }, { $group: { _id: null, open: { $sum: left }, late: { $sum: { $cond: [{ $lt: ["$dueAt", new Date()] }, left, 0] } }, n: { $sum: 1 } } }]).toArray(); return { open: r?.open ?? 0, late: r?.late ?? 0, n: r?.n ?? 0 }; }
export type Report = Awaited<ReturnType<typeof report>>;
/** All numbers for a month come from one list of leads, so every part adds up to the same total. */
export async function report(ym?: string) {
  const m = month(ym), p = month(shiftMonth(m.ym, -1)), f = { ownerId: 1, stage: 1, source: 1, attribution: 1, firstReplyMin: 1, lostReason: 1, createdAt: 1 } as const, r = (x: { from: Date; to: Date }) => ({ createdAt: { $gte: x.from, $lt: x.to } });
  const [l, before, o, clicks, searches] = await Promise.all([leads().find(r(m), { projection: f }).toArray(), leads().countDocuments(r(p)), orders().find({ ...r(m), status: { $ne: "Cancelled" } }, { projection: { totals: 1, lines: 1, status: 1 } }).toArray(), col<any>("clicks").aggregate<{ _id: string; n: number }>([{ $match: { day: { $gte: m.ym + "-01", $lte: m.ym + "-31" } } }, { $group: { _id: "$place", n: { $sum: "$n" } } }, { $sort: { n: -1 } }]).toArray(), col<any>("searches").find({ found: false }).sort({ n: -1 }).limit(12).toArray()]);
  /* One pass over the month's leads fills every breakdown (was: a full filter per stage and per day, each re-parsing every date — O(days x leads)). Map insertion order is lead order, as before, so tied rows sort the same. */
  type Bucket = Map<string, { n: number; won: number }>;
  const add = (c: Bucket, k: string, won: boolean) => { const v = c.get(k) ?? { n: 0, won: 0 }; v.n++; if (won) v.won++; c.set(k, v); }, rows = (c: Bucket) => [...c].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.n - a.n);
  const sources: Bucket = new Map(), origins: Bucket = new Map(), pages: Bucket = new Map(), lost: Bucket = new Map(), stageN = new Map<string, number>(), dayN = new Map<string, number>(), replies: number[] = [];
  let won = 0;
  for (const x of l) { const w = x.stage === "Won"; if (w) won++; stageN.set(x.stage, (stageN.get(x.stage) ?? 0) + 1); const day = new Date(+new Date(x.createdAt) + 4 * 3600_000).toISOString().slice(0, 10); dayN.set(day, (dayN.get(day) ?? 0) + 1); if (x.firstReplyMin !== null) replies.push(x.firstReplyMin); add(sources, SOURCES[x.source as Source], w); add(origins, cameFrom(x.attribution ?? {}), w); add(pages, x.attribution?.page || x.attribution?.landing || "Not known", w); add(lost, x.lostReason ?? "", w); }
  const products = new Map<string, { n: number; qty: number }>(); let sales = 0;
  for (const x of o) { if (x.status !== "New" && !x.totals.needsQuote) sales += x.totals.totalFils; for (const i of x.lines) { const v = products.get(i.name) ?? { n: 0, qty: 0 }; v.n++; v.qty += i.qty; products.set(i.name, v); } }
  return { ...m, prev: p, total: l.length, before, won, reply: median(replies), stages: STAGES.map((s) => ({ stage: s, n: stageN.get(s) ?? 0 })), sources: rows(sources), origins: rows(origins).slice(0, 8), pages: rows(pages).slice(0, 8), lost: rows(lost).filter((x) => x.name), days: daysOf(m.ym).map((d) => ({ day: d, n: dayN.get(d) ?? 0 })), orders: o.length, sales, products: [...products].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.n - a.n).slice(0, 8), clicks: clicks.reduce((s, c) => s + c.n, 0), searches: searches.map((s) => ({ q: String(s._id), n: s.n as number })) };
}

export type Dashboard = Awaited<ReturnType<typeof dashboard>>;
const dayOf = { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "Asia/Dubai" } };
/** Money counts the same way as report() sales: confirmed, preparing or delivered orders that have a price. New, cancelled and price-needed orders add nothing. */
const moneySum = { $sum: { $cond: [{ $and: [{ $in: ["$status", ["Confirmed", "Preparing", "Delivered"]] }, { $eq: ["$totals.needsQuote", false] }] }, "$totals.totalFils", 0] } };
/**
 * Home graphs for one period, grouped in Mongo by Dubai day (never loads every document).
 * The caller says which sections the person's role may see; a section not asked for is not queried and comes back null.
 * Orders per day counts orders received, cancelled ones left out. Enquiry stages are where enquiries stand now, not a history.
 */
export async function dashboard(key: RangeKey, see: { leads: boolean; orders: boolean }) {
  const p = periodFor(key), cur = { createdAt: { $gte: p.from, $lt: p.to } }, prev = { createdAt: { $gte: p.prevFrom, $lt: p.prevTo } };
  const leadPart = async () => {
    /* One grouped scan of the period (day x stage x source, at most days*5*7 rows) feeds per-day, stages and sources; one grouped scan of the previous period feeds both before-counts. Was five queries / three scans of the same range. */
    const [cells, prevCells] = await Promise.all([
      leads().aggregate<{ _id: { day: string; stage: string; source: string }; n: number }>([{ $match: cur }, { $group: { _id: { day: dayOf, stage: "$stage", source: "$source" }, n: { $sum: 1 } } }]).toArray(),
      leads().aggregate<{ _id: string; n: number }>([{ $match: prev }, { $group: { _id: "$stage", n: { $sum: 1 } } }]).toArray()]);
    const perDay = new Map<string, number>(), stageN = new Map<string, number>(), sourceN = new Map<string, number>(); let total = 0;
    for (const c of cells) { total += c.n; perDay.set(c._id.day, (perDay.get(c._id.day) ?? 0) + c.n); stageN.set(c._id.stage, (stageN.get(c._id.stage) ?? 0) + c.n); sourceN.set(c._id.source, (sourceN.get(c._id.source) ?? 0) + c.n); }
    const before = prevCells.reduce((s, x) => s + x.n, 0), wonBefore = prevCells.find((x) => x._id === "Won")?.n ?? 0;
    return { total, before, won: stageN.get("Won") ?? 0, wonBefore, perDay: fillDays(p.days, [...perDay].map(([day, n]) => ({ day, n }))), stages: STAGES.map((s) => ({ stage: s, n: stageN.get(s) ?? 0 })), sources: [...sourceN].map(([id, n]) => ({ label: SOURCES[id as Source] ?? id, n })).sort((a, b) => b.n - a.n) };
  };
  const orderPart = async () => {
    const live = { ...cur, status: { $ne: "Cancelled" } };
    const [cells, top, beforeRows] = await Promise.all([
      orders().aggregate<{ _id: { day: string; status: string }; n: number; money: number }>([{ $match: cur }, { $group: { _id: { day: dayOf, status: "$status" }, n: { $sum: 1 }, money: moneySum } }]).toArray(), // per-day x status in one scan; cancelled feeds only status counts
      orders().aggregate<{ _id: string; qty: number; revenue: number }>([{ $match: live }, { $unwind: "$lines" }, { $group: { _id: "$lines.name", qty: { $sum: "$lines.qty" }, revenue: { $sum: { $cond: [{ $eq: ["$lines.unitFils", null] }, 0, { $multiply: ["$lines.qty", "$lines.unitFils"] }] } } } }, { $sort: { qty: -1, revenue: -1 } }, { $limit: 8 }]).toArray(),
      orders().aggregate<{ _id: null; n: number; money: number }>([{ $match: { ...prev, status: { $ne: "Cancelled" } } }, { $group: { _id: null, n: { $sum: 1 }, money: moneySum } }]).toArray()]);
    const before = beforeRows[0] ?? { n: 0, money: 0 }, perDay = new Map<string, { n: number; money: number }>(), statusN = new Map<string, number>(); let total = 0, money = 0;
    for (const c of cells) { statusN.set(c._id.status, (statusN.get(c._id.status) ?? 0) + c.n); if (c._id.status === "Cancelled") continue; const d = perDay.get(c._id.day) ?? { n: 0, money: 0 }; d.n += c.n; d.money += c.money; perDay.set(c._id.day, d); total += c.n; money += c.money; }
    return { total, money, before: before.n, moneyBefore: before.money, ordersPerDay: fillDays(p.days, [...perDay].map(([day, v]) => ({ day, n: v.n }))), moneyPerDay: fillDays(p.days, [...perDay].map(([day, v]) => ({ day, n: v.money }))), statuses: ORDER_STATUS.map((s) => ({ status: s, n: statusN.get(s) ?? 0 })), top: top.map((x) => ({ name: x._id, qty: x.qty, revenue: x.revenue })) };
  };
  const [leadData, orderData] = await Promise.all([see.leads ? leadPart() : null, see.orders ? orderPart() : null]);
  return { period: p, leads: leadData, orders: orderData };
}

export type CrmStats = Awaited<ReturnType<typeof crmStats>>;
/** CRM strip for Home. ownerId null = whole team (HR/admin); a staff id scopes every number to that person's chats and leads, so own-only roles never see team totals. Broadcast results are team-wide and only asked for by HR. */
export async function crmStats(key: RangeKey, ownerId: string | null, seeBroadcasts: boolean) {
  const p = periodFor(key), now = new Date(), inPeriod = { $gte: p.from, $lt: p.to };
  const convScope = ownerId ? { ownerId } : {}, leadScope = ownerId ? { ownerId } : {};
  const messagesCol = col<Message>("messages"), convs = col<Conversation>("conversations");
  /* Team: one messages scan grouped by direction+sender feeds both volume and the agent table (was two scans of the same period). Own-only: read that person's chat ids first (ownerId index), then match messages by conversationId — was a $lookup join for every message in the period (100k joins to keep one person's). */
  const volumeAndAgents = async () => {
    if (!ownerId) {
      const rows = await messagesCol.aggregate<{ _id: { direction: string; by: string | null }; n: number }>([{ $match: { at: inPeriod, internal: { $ne: true } } }, { $group: { _id: { direction: "$direction", by: "$by" }, n: { $sum: 1 } } }]).toArray();
      const vol = { in: 0, out: 0 }, agents: { name: string; sent: number }[] = [];
      for (const r of rows) { if (r._id.direction === "in") vol.in += r.n; else if (r._id.direction === "out") { vol.out += r.n; if (r._id.by !== null) agents.push({ name: r._id.by, sent: r.n }); } }
      return { vol, agents: agents.sort((a, b) => b.sent - a.sent).slice(0, 6) };
    }
    const ids = (await convs.find({ ownerId }, { projection: { _id: 1 } }).toArray()).map((c) => c._id);
    if (!ids.length) return { vol: { in: 0, out: 0 }, agents: [] as { name: string; sent: number }[] };
    const rows = await messagesCol.aggregate<{ _id: string; n: number }>([{ $match: { conversationId: { $in: ids }, at: inPeriod, internal: { $ne: true } } }, { $group: { _id: "$direction", n: { $sum: 1 } } }]).toArray();
    return { vol: { in: rows.find((r) => r._id === "in")?.n ?? 0, out: rows.find((r) => r._id === "out")?.n ?? 0 }, agents: [] as { name: string; sent: number }[] };
  };
  /* Exact median from the middle row(s) only: count, then skip to the centre in firstReplyMin order. Was up to 5,000 rows shipped to the app — and silently the wrong median past 5,000 replies. */
  const replyMedian = async () => {
    const w = { ...leadScope, createdAt: inPeriod, firstReplyMin: { $ne: null } }, n = await leads().countDocuments(w as any);
    if (!n) return null;
    const mid = await leads().find(w as any, { projection: { _id: 0, firstReplyMin: 1 } }).sort({ firstReplyMin: 1, _id: 1 }).skip(n % 2 ? n >> 1 : n / 2 - 1).limit(n % 2 ? 1 : 2).toArray();
    return median(mid.map((r) => r.firstReplyMin!));
  };
  const [{ vol, agents }, firstReplyMedianMin, snoozed, unresolved, waiting, pipelineRows, broadcastRows] = await Promise.all([
    volumeAndAgents(),
    replyMedian(),
    convs.countDocuments({ ...convScope, status: "snoozed", snoozedUntil: { $gt: now } }),
    convs.countDocuments({ ...convScope, status: { $ne: "resolved" }, $nor: [{ status: "snoozed", snoozedUntil: { $gt: now } }] }),
    convs.countDocuments({ ...convScope, waitingSince: { $ne: null }, status: { $ne: "resolved" } }),
    leads().aggregate<{ _id: null; valueFils: number; weightedFils: number; deals: number }>([{ $match: { ...leadScope, stage: { $in: ["New", "Contacted", "Quoted"] }, dealValueFils: { $gt: 0 } } }, { $group: { _id: null, valueFils: { $sum: "$dealValueFils" }, weightedFils: { $sum: { $round: { $multiply: [{ $max: [0, "$dealValueFils"] }, { $divide: [{ $min: [100, { $max: [0, { $round: { $ifNull: ["$probability", 0] } }] }] }, 100] }] } } }, deals: { $sum: 1 } } }]).toArray(), // summed in Mongo, weighted per deal as weightedFils does; no 5,000-row cap
    seeBroadcasts ? col<Broadcast>("broadcasts").aggregate<{ _id: null; campaigns: number; sent: number; delivered: number; read: number; failed: number }>([{ $match: { createdAt: inPeriod } }, { $group: { _id: null, campaigns: { $sum: 1 }, sent: { $sum: "$sent" }, delivered: { $sum: "$delivered" }, read: { $sum: "$read" }, failed: { $sum: "$failed" } } }]).toArray() : Promise.resolve([]),
  ]);
  const b = broadcastRows[0];
  return {
    volume: vol,
    firstReplyMedianMin,
    unresolved, snoozed, waiting,
    pipeline: { valueFils: pipelineRows[0]?.valueFils ?? 0, weightedFils: pipelineRows[0]?.weightedFils ?? 0, deals: pipelineRows[0]?.deals ?? 0 },
    agents,
    broadcasts: seeBroadcasts ? { campaigns: b?.campaigns ?? 0, sent: b?.sent ?? 0, delivered: b?.delivered ?? 0, read: b?.read ?? 0, failed: b?.failed ?? 0 } : null,
  };
}
