import { randomBytes } from "node:crypto";
import { ObjectId, type ClientSession } from "mongodb";
import { canMove, type OrderStatus } from "@/core/crm";
import type { Attribution } from "@/core/attribution";
import { DEFAULT_MARGIN_BPS, effectiveVat } from "@/core/pricing";
import { orderTotals, type PriceRules } from "@/core/totals";
import { aed } from "@/core/money";
import type { SpamInfo } from "@/core/spam";
import type { Contact, Line, Order, Totals } from "../crm-types";
import type { Settings } from "../types";
import { defaultSettings } from "../default-settings";
import { col, inTransaction, nextNumber } from "../db";
import { products } from "./catalog";
import { adjustForOrderEdit, releaseForOrder, reserveForOrder } from "./stock";
import { announce, insertLead } from "./leads";
import { customers, log, notify, staffWith } from "./people";
import { later } from "../later";
export const orders = () => col<Order>("orders");
/** Delivery fee is unknown until the owner sets one, so it is confirmed with the order and not guessed. */
export const priceRules = (s: Settings): PriceRules => ({ vatBps: s.vatBps, pricesIncludeVat: s.pricesIncludeVat, freeDeliveryFromFils: s.freeDeliveryFromFils, deliveryFils: s.deliveryFils ?? 0 });
export function totalsFor(lines: Line[], s: Settings): Totals { const t = orderTotals(lineSum(lines), priceRules(s)); return s.deliveryFils === null && t.goodsFils < s.freeDeliveryFromFils ? { ...t, deliveryFils: null } : t; }
/** Settings saved before defaultMarginBps existed read as 25% profit on cost. Nothing is written back. */
export const readSettings = async (session?: ClientSession): Promise<Settings> => { const s = await col<Settings>("settings").findOne({ _id: "site" }, { session }); return s ? { ...s, defaultMarginBps: s.defaultMarginBps ?? DEFAULT_MARGIN_BPS, showStockQtyDefault: s.showStockQtyDefault ?? false, defaultLowStockAt: s.defaultLowStockAt ?? 5 } : defaultSettings(); };
export const lineSum = (l: Line[]) => l.map((x) => ({ productId: x.productId ?? 0, qty: x.qty, unitFils: x.unitFils, vatBps: x.vatBps, pricesIncludeVat: x.pricesIncludeVat }));
/** Fill in the effective VAT on lines that do not carry a snapshot yet, using the shop default.
    Lines that already have a snapshot keep it, so editing an old order/quote never reprices its VAT. */
export const stampVat = (lines: Line[], s: Pick<Settings, "vatBps" | "pricesIncludeVat">): Line[] => lines.map((l) => ({ ...l, vatBps: l.vatBps ?? s.vatBps, pricesIncludeVat: l.pricesIncludeVat ?? s.pricesIncludeVat }));
export async function linesFor(items: { id: number; qty: number }[], session?: ClientSession): Promise<Line[]> {
  /* One after the other: a transaction cannot start with two questions at the same time. */
  const s = await readSettings(session), rows = await products().find({ _id: { $in: items.map((i) => i.id) }, hidden: false }, { projection: { slug: 1, name: 1, sku: 1, priceFils: 1, vatBpsOverride: 1, pricesIncludeVatOverride: 1, images: { $slice: 1 } }, session }).toArray();
  return items.flatMap((i) => { const p = rows.find((r) => r._id === i.id); if (!p) return []; const v = effectiveVat(p, s); return [{ productId: p._id, slug: p.slug, name: p.name, sku: p.sku, imageKey: p.images[0]?.key ?? null, qty: i.qty, unitFils: p.priceFils, vatBps: v.vatBps, pricesIncludeVat: v.pricesIncludeVat }]; });
}
/** Alerts the people who prepare orders. A failed alert never loses the order. */
export async function tellOrders(o: Order) { try { await notify((await staffWith("orders")).map((x) => x.id), `${o.status === "New" ? "New order" : "Order to prepare"} ${o.no}, ${o.contact.company || o.contact.name}`, `/admin/orders/${o._id}/`, `order:${o._id}`); } catch (e) { console.error("Order alert failed", (e as Error).message); } }
export type Placed = { order: Order; repeat: boolean } | { changed: true; totalFils: number };
/** Prices always come from the catalogue. `seenFils` is the total the customer saw; a different total is shown to them before anything is saved. */
export async function placeOrder(i: { key: string; items: { id: number; qty: number }[]; contact: Contact; seenFils: number; attribution?: Attribution; spam?: SpamInfo }): Promise<Placed> {
  const old = await orders().findOne({ key: i.key }); if (old) return { order: old, repeat: true };
  try {
    const known = await customers().findOne({ $or: [{ phone: i.contact.phone }, { mergedPhones: i.contact.phone }] }, { projection: { _id: 1 } });
    const r = await inTransaction(async (s) => {
      const lines = await linesFor(i.items, s); if (!lines.length) throw new Error("Your cart is empty");
      const totals = totalsFor(lines, await readSettings(s)); if (totals.totalFils !== i.seenFils) return { changed: true as const, totalFils: totals.totalFils };
      const now = new Date(), no = await nextNumber("LSC", 5, s, now), _id = new ObjectId();
      const lead = await insertLead({ contact: i.contact, source: "checkout", summary: `${no}, ${lines.length} ${lines.length === 1 ? "product" : "products"}, ${totals.needsQuote ? "price needed" : aed(totals.totalFils)}`, message: i.contact.notes, attribution: i.attribution, orderId: _id, at: now, spam: i.spam }, s);
      if (!i.spam?.held) await reserveForOrder(_id, lines, "Customer", s); /* held orders reserve nothing until staff release */ /* tracked stock decremented atomically; insufficient stock aborts the whole order */
      const order: Order = { _id, no, stockReserved: !i.spam?.held, ...(i.spam ? { spam: i.spam } : {}), token: randomBytes(18).toString("base64url"), key: i.key, customerId: lead.customerId, leadId: lead._id, contact: i.contact, lines, totals, status: "New", handlerId: null, deliveryAt: null, paymentMethod: "", payments: [], checks: [], version: 1, history: [{ at: now, by: "Customer", text: "Order placed on the website" }], createdAt: now, updatedAt: now };
      await orders().insertOne(order, { session: s }); await col<{ _id: string }>("carts").deleteOne({ _id: i.key }, { session: s });
      return { order, repeat: false, lead };
    });
    if ("changed" in r) return r;
    if (!r.order.spam?.held) { await announce(r.lead); await tellOrders(r.order); }
    /* Shop + customer order emails, after the answer. Repeat checkouts return above,
       and each send is claimed once, so retries never duplicate. SMTP failure never loses the order. */
    if (!r.order.spam?.held) later("Order email failed", async () => { const { emailNewOrder } = await import("../order-email"); await emailNewOrder(r.order); });
    if (!r.order.spam?.held) later("Automation failed", async () => {
      const { runAutomations } = await import("./automations"), customerId = String(r.lead.customerId);
      if (!known) await runAutomations({ trigger: "new-contact", eventId: `customer:${customerId}`, customerId, source: "checkout" });
      await runAutomations({ trigger: "new-lead", eventId: `lead:${r.lead._id}`, leadId: String(r.lead._id), customerId, orderId: String(r.order._id), source: "checkout" });
    });
    return { order: r.order, repeat: false };
  } catch (e) {
    if ((e as { code?: number }).code === 11000) { const o = await orders().findOne({ key: i.key }); if (o) return { order: o, repeat: true }; }
    throw e;
  }
}
export class Conflict extends Error { constructor(msg = "Someone else changed this while you had it open. Reload to see the latest version.") { super(msg); this.name = "Conflict"; } }
/** Every staff edit goes through here, so two people can never silently overwrite each other. */
export async function changeOrder(id: string, version: number, by: string, text: string, set: Partial<Order>, session?: ClientSession) {
  const now = new Date(), r = await orders().findOneAndUpdate({ _id: new ObjectId(id), version }, { $set: { ...set, updatedAt: now }, $inc: { version: 1 }, $push: { history: { at: now, by, text } } }, { returnDocument: "after", session });
  if (!r) throw new Conflict(); return r;
}
export async function moveOrder(id: string, version: number, to: OrderStatus, staff: { id: string; name: string }) {
  const o = await orders().findOne({ _id: new ObjectId(id) }); if (!o) throw new Error("Order not found");
  if (!canMove(o.status, to)) throw new Error(`An order cannot go from ${o.status} to ${to}`);
  if (to === "Confirmed" && o.totals.needsQuote) throw new Error("Add a price to every line before confirming");
  /* Stock moves in the same transaction as the status: cancel restocks once,
     un-cancel (Cancelled -> New) re-reserves and blocks if stock is gone.
     Confirm/Preparing/Delivered never touch stock again (already reserved at creation). */
  const r = await inTransaction(async (s) => {
    if (to === "Cancelled") await releaseForOrder(o._id, staff.name, s);
    if (o.status === "Cancelled" && to === "New") await reserveForOrder(o._id, o.lines, staff.name, s);
    return changeOrder(id, version, staff.name, `Moved to ${to}`, { status: to, handlerId: o.handlerId ?? staff.id, stockReserved: to !== "Cancelled" }, s);
  });
  if (to === "Confirmed" && o.leadId) await col<any>("leads").updateOne({ _id: o.leadId, stage: { $ne: "Lost" } }, { $set: { stage: "Won", waitingSince: null, updatedAt: new Date() } });
  /* Cancelling closes a still-open linked lead, so it stops waiting on the desk and in the inbox. A Won lead is left alone: the sale happened, only this order was cancelled. No lost reason is invented. */
  if (to === "Cancelled" && o.leadId) { const closed = await col<any>("leads").updateOne({ _id: o.leadId, stage: { $in: ["New", "Contacted", "Quoted"] } }, { $set: { stage: "Lost", waitingSince: null, followUpAt: null, updatedAt: new Date() } }); if (closed.modifiedCount) await log({ customerId: o.customerId, leadId: o.leadId, kind: "stage", title: `Enquiry closed: order ${o.no} was cancelled`, by: staff.name }); }
  await log({ customerId: o.customerId, leadId: o.leadId, kind: to === "Delivered" ? "delivery" : "order", title: `Order ${o.no}: ${to}`, by: staff.name });
  return r;
}
export type OrderEdit = Partial<Pick<Order, "lines" | "deliveryAt" | "paymentMethod" | "checks" | "contact">>;
/** Saves the whole order in one step. With `to`, it then moves on; nothing is saved when that move is not allowed. */
export async function editOrder(id: string, version: number, x: OrderEdit, staff: { id: string; name: string }, to: OrderStatus | null = null) {
  const o = await orders().findOne({ _id: new ObjectId(id) }); if (!o) throw new Error("Order not found"); if (o.status === "Delivered" || o.status === "Cancelled") throw new Error("This order is closed");
  const { lines: given, ...rest } = x, fixed = o.status !== "New"; if (given && fixed) throw new Error("Lines can be changed only until the order is confirmed"); if (given && !given.length) throw new Error("An order needs at least one line");
  const settings = await readSettings(), lines = given ? stampVat(given, settings) : undefined;
  const totals = lines ? totalsFor(lines, settings) : o.totals; if (to && !canMove(o.status, to)) throw new Error(`An order cannot go from ${o.status} to ${to}`); if (to === "Confirmed" && totals.needsQuote) throw new Error("Add a price to every line before confirming");
  const r = await inTransaction(async (s) => { if (lines) await adjustForOrderEdit(o._id, version, o.lines, lines, staff.name, s); return changeOrder(id, version, staff.name, "Saved the order", { ...rest, ...(lines && { lines, totals }) }, s); }); return to ? moveOrder(id, r.version, to, staff) : r;
}

/** Staff release a quarantined order: reserve stock now, then normal alerts/email. */
export async function releaseOrderSpam(id: string, by: string) {
  const o = await orders().findOne({ _id: new ObjectId(id), "spam.held": true }); if (!o) return null;
  const r = await inTransaction(async (s) => { await reserveForOrder(o._id, o.lines, by, s); return changeOrder(id, o.version, by, "Possible-spam hold released", { stockReserved: true, spam: { ...o.spam!, held: false } }, s); });
  if (r.leadId) await col<any>("leads").updateOne({ _id: r.leadId }, { $set: { "spam.held": false, waitingSince: new Date(), updatedAt: new Date() } });
  await tellOrders(r); later("Order email failed", async () => { const { emailNewOrder } = await import("../order-email"); await emailNewOrder(r); });
  return r;
}
