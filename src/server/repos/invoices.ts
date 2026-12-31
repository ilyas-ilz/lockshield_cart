import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import { addDays } from "@/core/dates";
import { invoiceProblems, invoiceTotals, paidFils } from "@/core/invoice";
import type { Invoice, Line } from "../crm-types";
import { col, inTransaction, nextNumber } from "../db";
import { Conflict, orders, readSettings, stampVat } from "./orders";
import { customers, log } from "./people";
export const invoices = () => col<Invoice>("invoices");
const money = (lines: Line[], i: { vatBps: number; pricesIncludeVat: boolean }) => { const t = invoiceTotals(lines, i.vatBps, i.pricesIncludeVat); return { netFils: t.netFils, vatFils: t.vatFils, totalFils: t.totalFils }; };
/** One open invoice per order. Pressing the button again opens the same draft. */
export async function invoiceFromOrder(orderId: string, by: string): Promise<Invoice> {
  const o = await orders().findOne({ _id: new ObjectId(orderId) }); if (!o) throw new Error("Order not found"); if (o.totals.needsQuote) throw new Error("Add a price to every line of the order first"); if (o.status === "Cancelled") throw new Error("This order is cancelled"); if (o.status === "New") throw new Error("Confirm the order first. Until then its products and prices can still change.");
  /* Delivery keeps the VAT basis snapshotted on the order totals; old orders have none and fall
     back to the shop default when the draft is made. Line VAT snapshots carry over as they are. */
  const lines: Line[] = [...o.lines, ...(o.totals.deliveryFils ? [{ productId: null, slug: null, name: "Delivery", sku: null, imageKey: null, qty: 1, unitFils: o.totals.deliveryFils, vatBps: o.totals.vatBps, pricesIncludeVat: o.totals.pricesIncludeVat }] : [])];
  return draft({ customerId: o.customerId, orderId: o._id, lines, buyer: { name: o.contact.company || o.contact.name, address: [o.contact.address, o.contact.emirate].filter(Boolean).join(", "), trn: o.contact.trn, notRegistered: false }, supplyDate: o.deliveryAt ?? new Date(), payments: o.payments, by });
}
export async function blankInvoice(customerId: string, by: string) { const c = await customers().findOne({ _id: new ObjectId(customerId) }); if (!c) throw new Error("Choose a customer"); return draft({ customerId: c._id, orderId: null, lines: [], buyer: { name: c.company || c.name, address: [c.address, c.emirate].filter(Boolean).join(", "), trn: c.trn, notRegistered: false }, supplyDate: new Date(), payments: [], by }); }
async function draft(i: { customerId: ObjectId; orderId: ObjectId | null; lines: Line[]; buyer: Invoice["buyer"]; supplyDate: Date; payments: Invoice["payments"]; by: string }): Promise<Invoice> {
  const st = await readSettings(), now = new Date(); return inTransaction(async (s) => {
    if (i.orderId) { const old = await invoices().findOne({ orderId: i.orderId, status: { $ne: "Credited" }, creditOf: null }, { session: s }); if (old) return old; await orders().updateOne({ _id: i.orderId }, { $set: { updatedAt: now } }, { session: s }); }
    const base = { vatBps: st.vatBps, pricesIncludeVat: st.pricesIncludeVat }, lines = stampVat(i.lines, base), v: Invoice = { _id: new ObjectId(), no: await nextNumber("DR", 5, s, now), orderId: i.orderId, customerId: i.customerId, seller: { legalName: st.legalName, address: st.address, trn: st.trn }, buyer: i.buyer, terms: st.bankDetails, lines, ...base, ...money(lines, base), status: "Draft", invoiceDate: now, supplyDate: i.supplyDate, dueAt: addDays(now, 14), payments: i.payments, officialNo: null, eInvoice: "Not sent", creditOf: null, creditReason: null, version: 1, createdAt: now, updatedAt: now };
    await invoices().insertOne(v, { session: s }); await log({ customerId: i.customerId, kind: "invoice", title: `${i.by} prepared invoice draft ${v.no}` }, s); return v; });
}
const find = async (id: string) => { const v = await invoices().findOne({ _id: new ObjectId(id) }); if (!v) throw new Error("Invoice not found"); return v; };
export async function saveInvoice(id: string, version: number, d: Pick<Invoice, "lines" | "buyer" | "invoiceDate" | "supplyDate" | "dueAt" | "terms">) { const v = await find(id); if (v.status !== "Draft") throw new Error("An issued invoice cannot be changed. Make a credit note instead."); const st = await readSettings(), lines = stampVat(d.lines, v), r = await invoices().updateOne({ _id: v._id, version, status: "Draft" }, { $set: { ...d, lines, seller: { legalName: st.legalName, address: st.address, trn: st.trn }, ...money(lines, v), updatedAt: new Date() }, $inc: { version: 1 } }); if (!r.modifiedCount) throw new Conflict(); }
/** Zoho Books owns the official number. Until it is connected, staff issue there and record its number here. */
export async function issueInvoice(id: string, version: number, officialNo: string, by: string) {
  const v = await find(id), bad = invoiceProblems(v); if (v.status !== "Draft") throw new Error("This invoice was already issued"); if (bad.length) throw new Error(bad[0]!); if (!/^[A-Z0-9][A-Z0-9/ -]{1,39}$/i.test(officialNo)) throw new Error("Enter the official invoice number from Zoho Books");
  if (await invoices().findOne({ officialNo, _id: { $ne: v._id } })) throw new Error("This official number is already on another invoice"); const r = await invoices().updateOne({ _id: v._id, version, status: "Draft" }, { $set: { status: "Issued", officialNo, updatedAt: new Date() }, $inc: { version: 1 } }); if (!r.modifiedCount) throw new Conflict(); await log({ customerId: v.customerId, kind: "invoice", title: `Invoice ${officialNo} issued`, by });
}
export async function addPayment(id: string, amountFils: number, method: string, at: Date, by: string) {
  const v = await find(id); if (v.creditOf) throw new Error("A credit note does not take payments"); if (v.status !== "Issued") throw new Error("Issue the invoice before recording a payment"); if (amountFils < 1) throw new Error("Enter the amount received"); const left = v.totalFils - paidFils(v.payments); if (amountFils > left) throw new Error("This is more than the amount still open");
  const p = { id: randomUUID(), amountFils, method, at, by }, r = await invoices().updateOne({ _id: v._id, version: v.version }, { $push: { payments: p }, $inc: { version: 1 }, $set: { updatedAt: new Date() } }); if (!r.modifiedCount) throw new Conflict(); if (v.orderId) await orders().updateOne({ _id: v.orderId }, { $push: { payments: p } }); await log({ customerId: v.customerId, kind: "invoice", title: `Payment received for ${v.officialNo}`, text: method, by });
}
/** An issued invoice is never edited. A credit note cancels it in full, and a new draft can follow. */
export async function creditInvoice(id: string, reason: string, by: string) {
  if (!reason.trim()) throw new Error("Write why this invoice is credited"); const v = await find(id); if (v.status !== "Issued" || v.creditOf) throw new Error("Only an issued invoice can be credited");
  return inTransaction(async (s) => { const now = new Date(), r = await invoices().updateOne({ _id: v._id, status: "Issued", version: v.version }, { $set: { status: "Credited", updatedAt: now }, $inc: { version: 1 } }, { session: s }); if (!r.modifiedCount) throw new Conflict(); const c: Invoice = { ...v, _id: new ObjectId(), no: await nextNumber("CN", 5, s, now), status: "Draft", officialNo: null, creditOf: v.officialNo, creditReason: reason, invoiceDate: now, payments: [], version: 1, createdAt: now, updatedAt: now }; await invoices().insertOne(c, { session: s }); await log({ customerId: v.customerId, kind: "invoice", title: `${by} credited invoice ${v.officialNo}`, text: reason }, s); return c; });
}
