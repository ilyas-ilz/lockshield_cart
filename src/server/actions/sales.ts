"use server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { ObjectId } from "mongodb";
import { has } from "@/core/access";
import { ORDER_STATUS, TASK_STATUS } from "@/core/crm";
import { fromDay, pastDueError, todayDubai } from "@/core/dates";
import { invoiceMail, isEmail, quoteMail } from "@/core/email";
import { paidFils } from "@/core/invoice";
import { toFils } from "@/core/money";
import { env } from "@/env";
import { sendEmail } from "../mailer";
import type { Line } from "../crm-types";
import { later } from "../later";
import { editOrder, moveOrder, orders, tellOrders } from "../repos/orders";
import { acceptQuote, createQuote, editQuote, quotes, setQuote } from "../repos/quotes";
import { addPayment, blankInvoice, creditInvoice, invoiceFromOrder, invoices, issueInvoice, saveInvoice } from "../repos/invoices";
import { createTask, isLink, linkFor, mayTask, moveTask, tasks } from "../repos/tasks";
import { customers, leads, listStaff, log, notify } from "../repos/people";
import { act, audit, Denied, slow, type Result, type Staff } from "../staff";
type P = Result | null; const id24 = (s: string) => { if (typeof s !== "string" || !/^[a-f0-9]{24}$/.test(s)) throw new Error("Record not found"); return s; }, str = (f: FormData, k: string, n = 2000) => String(f.get(k) ?? "").trim().slice(0, n), num = (v: number) => z.number({ error: "Reload the page and try again" }).int().parse(v), ver = (f: FormData) => z.coerce.number().int().parse(f.get("version"));
/* vatBps/pricesIncludeVat are the line's VAT snapshot (from the product, or kept from the saved
   document). Missing means the shop/document default is stamped in the repo. Cost is never a line field. */
const LineIn = z.object({ productId: z.number().int().nullable(), slug: z.string().max(300).nullable(), name: z.string().trim().min(1, "Every line needs a name").max(300), sku: z.string().max(100).nullable(), imageKey: z.string().regex(/^public\/img\/[a-z0-9-]+$/).nullable(), qty: z.number().int("Quantities must be whole numbers").min(1, "Quantities start at 1").max(99999), unit: z.string().max(20), vatBps: z.number().int().min(0).max(10000).nullable().optional(), pricesIncludeVat: z.boolean().nullable().optional() });
function lines(f: FormData): Line[] { let j: unknown; try { j = JSON.parse(String(f.get("lines") ?? "[]")); } catch { throw new Error("The lines could not be read. Reload the page."); } return z.array(LineIn).max(200, "At most 200 lines").parse(j).map(({ unit, ...l }) => { const u = unit.trim() === "" ? null : toFils(unit); if (unit.trim() && u === null) throw new Error(`The price of “${l.name.slice(0, 40)}” is not a number`); return { ...l, unitFils: u }; }); }
const day = (f: FormData, k: string, label: string) => { const d = fromDay(str(f, k)); if (!d) throw new Error(`Choose the ${label}`); return d; }, days = (f: FormData) => z.coerce.number().int().min(1, "Validity must be at least one day").max(365).parse(f.get("days"));

/* Automation trigger after a real status move. Version makes the event id stable per move. */
async function orderAutomation(id: string, to: string) { const o = await orders().findOne({ _id: new ObjectId(id) }, { projection: { customerId: 1, version: 1, leadId: 1 } }); if (!o) return; later("Automation failed", async () => (await import("../repos/automations")).runAutomations({ trigger: "order-status", eventId: `order:${id}:${to}:${o.version}`, orderId: id, customerId: String(o.customerId), leadId: o.leadId ? String(o.leadId) : undefined, orderStatus: to })); }
export const orderStatus = async (id: string, version: number, _: P, f: FormData) => act(["orders"], async (s) => { const to = z.enum(ORDER_STATUS).parse(f.get("to")); await moveOrder(id24(id), num(version), to, s); await orderAutomation(id, to); return moved(id, to); });
/** After a cancel, an invoice may still be open. Staff hear about it at once instead of at the end of the month. */
async function moved(id: string, to: string) { revalidateTag("products", "max"); const v = to === "Cancelled" ? await invoices().findOne({ orderId: new ObjectId(id), status: { $in: ["Draft", "Issued"] }, creditOf: null }, { projection: { no: 1, officialNo: 1, status: 1 } }) : null; return `Order is now ${to.toLowerCase()}${v ? `. Invoice ${v.officialNo ?? v.no} is still ${v.status === "Issued" ? "open: ask accounts for a credit note" : "a draft: do not issue it"}` : ""}`; }
/** One save for the whole order page. A button with a status saves first, then moves the order. */
export const saveOrder = async (id: string, version: number, _: P, f: FormData) => act(["orders"], async (s) => {
  const o = await orders().findOne({ _id: new ObjectId(id24(id)) }); if (!o) throw new Error("Order not found");
  const to = f.get("to") ? z.enum(ORDER_STATUS).parse(f.get("to")) : null, d = str(f, "delivery"), at = d ? fromDay(d) : null; if (d && !at) throw new Error("Choose a real date");
  /* A newly set delivery date must be today or later (same rule as tasks): it is the agreed
     delivery day, and the history already records when an order was marked delivered. An
     existing past date saved unchanged still works, so overdue orders are not blocked. */
  if (d && d < todayDubai() && d !== (o.deliveryAt ? todayDubai(new Date(o.deliveryAt)) : "")) throw new Error("Choose today or a future date");
  const trn = z.string().refine((x) => !x || /^\d{15}$/.test(x), "A UAE TRN has 15 digits").parse(str(f, "trn", 30).replace(/\s/g, ""));
  await editOrder(id, num(version), { ...(f.has("lines") && { lines: lines(f) }), deliveryAt: at, paymentMethod: str(f, "method", 60), checks: f.getAll("check").map((c) => String(c).slice(0, 80)), contact: { ...o.contact, address: str(f, "address", 300), company: str(f, "company", 120), trn } }, s, to);
  if (to && to !== o.status) await orderAutomation(id, to);
  if (f.has("lines")) revalidateTag("products", "max"); return to ? moved(id, to) : "Order saved";
});
export const orderInvoice = async (id: string) => act(["accounts"], async (s) => { const v = await invoiceFromOrder(id24(id), s.name); return { msg: "Invoice draft ready", href: `/admin/invoices/${v._id}/` }; });

async function myQuote(s: Staff, id: string) { const q = await quotes().findOne({ _id: new ObjectId(id24(id)) }); if (!q) throw new Error("Quotation not found"); if (s.own && q.ownerId !== s.id) throw new Denied(); return q; }
export const newQuote = async (customerId: string, leadId: string | null, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => { if (s.own) { const l = await leads().findOne({ customerId: new ObjectId(id24(customerId)), ownerId: s.id }); if (!l) throw new Denied(); } if (leadId && !(await leads().findOne({ _id: new ObjectId(id24(leadId)), customerId: new ObjectId(id24(customerId)), ...(s.own && { ownerId: s.id }) }))) throw new Denied(); const q = await createQuote({ customerId: new ObjectId(id24(customerId)), leadId: leadId ? new ObjectId(id24(leadId)) : null, lines: lines(f), days: days(f), terms: str(f, "terms"), staff: s }); return { msg: `Quotation ${q.no} saved`, href: `/admin/quotes/${q._id}/` }; });
export const saveQuote = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => { await myQuote(s, id); await editQuote(id, ver(f), lines(f), days(f), str(f, "terms")); return "Quotation saved"; });
export const quoteStatus = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => { await myQuote(s, id); await setQuote(id, z.enum(["Sent", "Declined"]).parse(f.get("to")), s.name); return "Saved"; });
export const quoteToOrder = async (id: string) => act(["hr", "sales", "orders"], async (s) => { await myQuote(s, id); const o = await acceptQuote(id, s); await tellOrders(o); revalidateTag("products", "max"); await orderAutomation(String(o._id), o.status); return { msg: `Order ${o.no} created`, ...(!s.own && has(s.roles, ["orders", "accounts"]) && { href: `/admin/orders/${o._id}/` }) }; });

/** Emails the quotation with its customer link. Same roles and own-only rule as the quote page.
    Lines carry selling prices only; cost/margin never reach the template. */
export const quoteEmail = async (id: string) => act(["hr", "sales", "orders"], async (s) => {
  await slow("email-quote", 20, 10, s); const q = await myQuote(s, id);
  if (q.status === "Draft") throw new Error("Mark the quotation as sent first, so the customer link works.");
  const to = isEmail(q.contact.email) ? q.contact.email : (await customers().findOne({ _id: q.customerId }, { projection: { email: 1 } }))?.email;
  if (!isEmail(to)) throw new Error("This customer has no email address. Add one on the customer record first.");
  await sendEmail(to, quoteMail({ siteUrl: env.SITE_URL, name: q.contact.name, no: q.no, url: `${env.SITE_URL}/quote/${q.token}/`, validUntil: q.validUntil, lines: q.lines, goodsFils: q.totals.goodsFils, deliveryFils: q.totals.deliveryFils, vatFils: q.totals.vatFils, totalFils: q.totals.totalFils, terms: q.terms }));
  await log({ customerId: q.customerId, leadId: q.leadId, kind: "quote", title: `Quotation ${q.no} emailed`, text: to, by: s.name });
  await audit(s, "Emailed quotation", q.no, { to });
  if (q.ownerId !== s.id) await notify([q.ownerId], `${s.name} emailed quotation ${q.no} to the customer`, `/admin/quotes/${id}/`);
  return `Quotation ${q.no} emailed to ${to}`;
});

export const newInvoice = async (_: P, f: FormData) => act(["accounts"], async (s) => { const v = await blankInvoice(id24(str(f, "customerId")), s.name); return { msg: "Draft ready", href: `/admin/invoices/${v._id}/` }; });
export const editInvoice = async (id: string, _: P, f: FormData) => act(["accounts"], async (s) => { await saveInvoice(id24(id), ver(f), { lines: lines(f), buyer: { name: str(f, "buyerName", 200), address: str(f, "buyerAddress", 400), trn: str(f, "buyerTrn", 30).replace(/\s/g, ""), notRegistered: f.get("notRegistered") === "on" }, invoiceDate: day(f, "invoiceDate", "invoice date"), supplyDate: day(f, "supplyDate", "supply date"), dueAt: day(f, "dueAt", "due date"), terms: str(f, "terms") }); await audit(s, "Edited invoice draft", id); return "Draft saved"; });
export const issue = async (id: string, version: number, _: P, f: FormData) => act(["accounts"], async (s) => { const no = str(f, "officialNo", 40); await issueInvoice(id24(id), num(version), no, s.name); await audit(s, "Issued invoice", id, { no }); return `Invoice ${no} is issued and locked`; });
export const pay = async (id: string, _: P, f: FormData) => act(["accounts"], async (s) => { const a = toFils(str(f, "amount", 20)); if (!a) throw new Error("Enter the amount received"); await addPayment(id24(id), a, str(f, "method", 60) || "Bank transfer", day(f, "date", "payment date"), s.name); await audit(s, "Recorded payment", id, { a }); return "Payment recorded"; });
export const credit = async (id: string, _: P, f: FormData) => act(["accounts"], async (s) => { const c = await creditInvoice(id24(id), str(f, "reason", 300), s.name); await audit(s, "Credited invoice", id); return { msg: "Credit note draft ready", href: `/admin/invoices/${c._id}/` }; });

/** Emails an issued invoice (or credit note) summary to the customer. Accounts role only. */
export const invoiceEmail = async (id: string) => act(["accounts"], async (s) => {
  await slow("email-invoice", 20, 10, s);
  const v = await invoices().findOne({ _id: new ObjectId(id24(id)) }); if (!v) throw new Error("Invoice not found");
  if (v.status !== "Issued") throw new Error(v.status === "Draft" ? "Issue the invoice first. A draft can still change." : "This invoice was cancelled by a credit note. Email the credit note instead.");
  const c = await customers().findOne({ _id: v.customerId }, { projection: { email: 1, name: 1 } });
  if (!isEmail(c?.email)) throw new Error("This customer has no email address. Add one on the customer record first.");
  const no = v.officialNo ?? v.no;
  await sendEmail(c.email, invoiceMail({ siteUrl: env.SITE_URL, name: c.name || v.buyer.name, no, credit: !!v.creditOf, dueAt: v.dueAt, lines: v.lines, netFils: v.netFils, vatFils: v.vatFils, totalFils: v.totalFils, paidFils: paidFils(v.payments), terms: v.terms }));
  await log({ customerId: v.customerId, kind: "invoice", title: `${v.creditOf ? "Credit note" : "Invoice"} ${no} emailed`, text: c.email, by: s.name });
  await audit(s, "Emailed invoice", no, { to: c.email });
  return `${v.creditOf ? "Credit note" : "Invoice"} ${no} emailed to ${c.email}`;
});

export const addTask = async (_: P, f: FormData) => act([], async (s) => { const title = z.string().trim().min(3, "Write what needs to be done").max(200).parse(f.get("title")), d = str(f, "date"), at = d ? fromDay(d, str(f, "time") || "17:00") : null, type = str(f, "type"); if (d && !at) throw new Error("Choose a real date"); const past = pastDueError(at); if (past) throw new Error(past); const id = await createTask({ title, assigneeId: str(f, "assigneeId"), dueAt: at, link: isLink(type) ? await linkFor(type, str(f, "id", 40), s) : null, note: str(f, "note") }, s); return { msg: "Task given", href: `/admin/tasks/${id}/` }; });
export const taskStatus = async (id: string, _: P, f: FormData) => act([], async (s) => { await moveTask(id24(id), z.enum(TASK_STATUS).parse(f.get("status")), s); return "Task updated"; });
export const taskComment = async (id: string, _: P, f: FormData) => act([], async (s) => { const t = await tasks().findOne({ _id: new ObjectId(id24(id)) }), text = str(f, "text"); if (!t || !mayTask(t, s)) throw new Error("Task not found"); if (!text) throw new Error("Write a comment first"); await tasks().updateOne({ _id: t._id }, { $push: { comments: { at: new Date(), by: s.name, text } }, $set: { updatedAt: new Date() } }); await notify([t.assigneeId, t.byId].filter((x) => x !== s.id), `${s.name} wrote on “${t.title}”`, `/admin/tasks/${id}/`); return "Comment added"; });
export const taskChange = async (id: string, _: P, f: FormData) => act([], async (s) => { const t = await tasks().findOne({ _id: new ObjectId(id24(id)) }); if (!t || !mayTask(t, s)) throw new Error("Task not found"); const d = str(f, "date"), at = d ? fromDay(d, str(f, "time") || "17:00") : null, to = str(f, "assigneeId"); if (d && !at) throw new Error("Choose a real date"); /* Only a changed due date must be today or later: saving an overdue task as it is (or reassigning it) still works. */ const sameDue = !!at && !!t.dueAt && Math.floor(at.getTime() / 60_000) === Math.floor(new Date(t.dueAt).getTime() / 60_000), past = sameDue ? null : pastDueError(at); if (past) throw new Error(past); if (to && to !== t.assigneeId && !(await listStaff()).some((x) => x.id === to)) throw new Error("Choose who should do it"); await tasks().updateOne({ _id: t._id }, { $set: { dueAt: at, assigneeId: to || t.assigneeId, updatedAt: new Date() } }); if (to && to !== t.assigneeId && to !== s.id) await notify([to], `${s.name} gave you a task: ${t.title}`, `/admin/tasks/${id}/`); return "Task updated"; });
