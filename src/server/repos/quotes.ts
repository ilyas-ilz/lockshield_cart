import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { addDays } from "@/core/dates";
import type { Contact, Line, Order, Quote } from "../crm-types";
import { col, inTransaction, nextNumber } from "../db";
import { Conflict, orders, readSettings, stampVat, totalsFor } from "./orders";
import { customers, leads, log } from "./people";
import { reserveForOrder } from "./stock";
export const quotes = () => col<Quote>("quotes");
export const QUOTE_TERMS = "Prices are in AED. VAT is shown separately. Delivery inside the UAE is agreed when you order.";
export async function createQuote(i: { customerId: ObjectId; leadId: ObjectId | null; lines: Line[]; days: number; terms: string; staff: { id: string; name: string } }) {
  const c = await customers().findOne({ _id: i.customerId }); if (!c) throw new Error("Choose a customer"); if (!i.lines.length) throw new Error("Add at least one line"); if (i.lines.some((l) => l.unitFils === null)) throw new Error("Every line needs a price");
  const settings = await readSettings(), lines = stampVat(i.lines, settings), totals = totalsFor(lines, settings), now = new Date(), contact: Contact = { name: c.name, phone: c.phone, email: c.email, company: c.company, trn: c.trn, emirate: c.emirate, address: c.address, notes: "" };
  return inTransaction(async (s) => { const q: Quote = { _id: new ObjectId(), no: await nextNumber("QT", 5, s, now), token: randomBytes(18).toString("base64url"), customerId: c._id, leadId: i.leadId, orderId: null, contact, lines, totals, status: "Draft", ownerId: i.staff.id, validUntil: addDays(now, i.days), terms: i.terms, revision: 1, earlier: [], version: 1, createdAt: now, updatedAt: now }; await quotes().insertOne(q, { session: s }); await log({ customerId: c._id, leadId: i.leadId, kind: "quote", title: `${i.staff.name} prepared quotation ${q.no}`, by: i.staff.name }, s); return q; });
}
/** A quote the customer may have seen is kept as an earlier revision before it changes. */
export async function editQuote(id: string, version: number, given: Line[], days: number, terms: string) {
  const q = await quotes().findOne({ _id: new ObjectId(id) }); if (!q) throw new Error("Quotation not found"); if (q.status === "Accepted") throw new Error("This quotation was accepted. Change the order instead."); if (!given.length || given.some((l) => l.unitFils === null)) throw new Error("Every line needs a price");
  const settings = await readSettings(), lines = stampVat(given, settings), now = new Date(), seen = q.status !== "Draft", totals = totalsFor(lines, settings);
  const r = await quotes().findOneAndUpdate({ _id: q._id, version }, { $set: { lines, totals, terms, validUntil: addDays(now, days), status: "Draft", updatedAt: now }, $inc: { version: 1, ...(seen && { revision: 1 }) }, ...(seen && { $push: { earlier: { revision: q.revision, at: now, lines: q.lines, totals: q.totals } } }) } as any, { returnDocument: "after" }); if (!r) throw new Conflict(); return r;
}
export async function setQuote(id: string, status: "Sent" | "Declined", by: string) {
  const q = await quotes().findOneAndUpdate({ _id: new ObjectId(id), status: { $ne: "Accepted" } }, { $set: { status, updatedAt: new Date() }, $inc: { version: 1 } }); if (!q) throw new Error("This quotation was already accepted");
  if (status === "Sent" && q.leadId) await leads().updateOne({ _id: q.leadId, stage: { $in: ["New", "Contacted"] } }, { $set: { stage: "Quoted", waitingSince: null, updatedAt: new Date() } }); await log({ customerId: q.customerId, leadId: q.leadId, kind: "quote", title: `Quotation ${q.no} ${status === "Sent" ? "sent" : "declined"}`, by });
}
/** Turns an accepted quotation into one order, however often the button is pressed. */
export async function acceptQuote(id: string, staff: { id: string; name: string }): Promise<Order> {
  const key = `quote-${id}`, old = await orders().findOne({ key }); if (old) return old;
  try { return await inTransaction(async (s) => {
    const q = await quotes().findOne({ _id: new ObjectId(id) }, { session: s }); if (!q) throw new Error("Quotation not found");
    /* A checkout lead already has its order. Accepting a quotation for it must not create a second order or overwrite lead.orderId; a cancelled order does not block a fresh one. Erroring (rather than returning the old order) keeps the quotation un-accepted and tells staff where to work instead. */
    if (q.leadId) { const live = await orders().findOne({ leadId: q.leadId, status: { $ne: "Cancelled" } }, { session: s }); if (live?.key === key) return live; /* pressed twice: the first press already made this order */ if (live) throw new Error(`This enquiry already has order ${live.no}. Open that order instead of accepting this quotation.`); }
    const now = new Date(), _id = new ObjectId();
    await reserveForOrder(_id, q.lines, staff.name, s); /* insufficient tracked stock blocks acceptance, quote stays un-accepted */
    const o: Order = { _id, no: await nextNumber("LSC", 5, s, now), token: randomBytes(18).toString("base64url"), key, customerId: q.customerId, leadId: q.leadId, contact: q.contact, lines: q.lines, totals: q.totals, status: "Confirmed", stockReserved: true, handlerId: staff.id, deliveryAt: null, paymentMethod: "", payments: [], checks: [], version: 1, history: [{ at: now, by: staff.name, text: `Made from quotation ${q.no}` }], createdAt: now, updatedAt: now };
    await orders().insertOne(o, { session: s }); await quotes().updateOne({ _id: q._id }, { $set: { status: "Accepted", orderId: _id, updatedAt: now }, $inc: { version: 1 } }, { session: s });
    if (q.leadId) await leads().updateOne({ _id: q.leadId }, { $set: { stage: "Won", waitingSince: null, orderId: _id, updatedAt: now } }, { session: s }); await log({ customerId: q.customerId, leadId: q.leadId, kind: "order", title: `Quotation ${q.no} accepted, order ${o.no}`, by: staff.name }, s); return o; });
  } catch (e) { if ((e as { code?: number }).code === 11000) { const o = await orders().findOne({ key }); if (o) return o; } throw e; }
}
