import "server-only";
import type { ObjectId } from "mongodb";
import { enquiryMail, isEmail, orderMail, orderNotifyAddress, type Mail } from "@/core/email";
import { env } from "@/env";
import { col } from "./db";
import { emailReady, sendEmail } from "./mailer";
import { allowIdentity } from "./rate-limit";
import { log, notify, staffWith } from "./repos/people";
import type { Lead, Order } from "./crm-types";

/** Order/enquiry email alerts. Never blocks checkout: callers run this via later(),
    and every failure is logged + noticed instead of thrown into the customer flow.
    Idempotent: each send is claimed once in emailSends by a unique key, so a
    checkout retry / repeat submit never sends the same email twice. A failed
    claim may be reclaimed by a later retry; a sent claim never resends. */
type SendRow = { _id: string; kind: string; to: string; status: "sending" | "sent" | "failed"; at: Date; sentAt?: Date; error?: string };
const sends = () => col<SendRow>("emailSends");
const abs = (path: string) => `${env.SITE_URL.replace(/\/+$/, "")}${path}`;

async function claim(key: string, kind: string, to: string): Promise<boolean> {
  try { await sends().insertOne({ _id: key, kind, to, status: "sending", at: new Date() }); return true; }
  catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e;
    /* Only a previous failure may be retried; sending/sent means someone already owns it. */
    const r = await sends().findOneAndUpdate({ _id: key, status: "failed" }, { $set: { status: "sending", to, at: new Date() }, $unset: { error: "" } });
    return !!r;
  }
}

async function sendOnce(i: { key: string; kind: string; to: string; mail: Mail; customerId: ObjectId; leadId: ObjectId | null; label: string; href: string; roles: ("orders" | "hr" | "admin")[] }) {
  if (!isEmail(i.to)) return;
  /* Customer addresses are unverified: cap per recipient + global so the shop mailbox cannot be used to spam third parties. Shop alerts are exempt from the recipient cap. */
  if (i.kind.endsWith("customer") && (!(await allowIdentity("email-to", 3, 1440, i.to)) || !(await allowIdentity("email-all", 100, 1440, "all")))) { console.error("Customer email capped", { kind: i.kind }); return; }
  if (!(await claim(i.key, i.kind, i.to.toLowerCase()))) return;
  try {
    await sendEmail(i.to, i.mail);
    await sends().updateOne({ _id: i.key }, { $set: { status: "sent", sentAt: new Date() } });
    await log({ customerId: i.customerId, leadId: i.leadId, kind: i.kind.startsWith("order") ? "order" : "enquiry", title: `${i.label} email sent`, text: `To ${i.to.toLowerCase()}` }).catch(() => {});
  } catch (e) {
    const msg = (e as Error).message;
    await sends().updateOne({ _id: i.key }, { $set: { status: "failed", error: msg.slice(0, 300) } }).catch(() => {});
    console.error("Order/enquiry email failed", { kind: i.kind, error: msg });
    await log({ customerId: i.customerId, leadId: i.leadId, kind: i.kind.startsWith("order") ? "order" : "enquiry", title: `${i.label} email failed`, text: msg.slice(0, 300) }).catch(() => {});
    try { await notify((await staffWith(...i.roles)).map((x) => x.id), `${i.label} email could not be sent. Check Settings, Connections, Email.`, i.href, `email-failed:${i.key}`); } catch { /* notice failure must not mask the original */ }
  }
}

export async function emailNewOrder(o: Order) {
  if (o.spam?.held) return;
  if (!emailReady()) { console.error("Order email skipped: SMTP not connected", { order: o.no }); return; }
  const lines = o.lines.map((l) => ({ name: l.name, sku: l.sku, qty: l.qty, unitFils: l.unitFils }));
  const base = { siteUrl: env.SITE_URL, no: o.no, contact: o.contact, lines, goodsFils: o.totals.goodsFils, deliveryFils: o.totals.deliveryFils, vatFils: o.totals.vatFils, totalFils: o.totals.totalFils, needsQuote: o.totals.needsQuote };
  await sendOnce({ key: `order-shop:${o._id}`, kind: "order-shop", to: orderNotifyAddress(env), mail: orderMail({ ...base, audience: "shop", url: abs(`/admin/orders/${o._id}/`) }), customerId: o.customerId, leadId: o.leadId, label: `New order ${o.no} shop`, href: `/admin/orders/${o._id}/`, roles: ["orders", "admin"] });
  if (isEmail(o.contact.email)) await sendOnce({ key: `order-customer:${o._id}`, kind: "order-customer", to: o.contact.email, mail: orderMail({ ...base, audience: "customer", url: abs(`/order/${o.token}/`) }), customerId: o.customerId, leadId: o.leadId, label: `Order ${o.no} confirmation`, href: `/admin/orders/${o._id}/`, roles: ["orders", "admin"] });
}

export async function emailNewEnquiry(i: { lead: Lead; kindLabel: string; email: string; message: string }) {
  if (i.lead.spam?.held) return;
  if (!emailReady()) { console.error("Enquiry email skipped: SMTP not connected", { lead: String(i.lead._id) }); return; }
  const contact = { name: i.lead.name, phone: i.lead.phone, email: i.email, company: i.lead.company };
  const base = { siteUrl: env.SITE_URL, kindLabel: i.kindLabel, contact, summary: i.lead.summary, message: i.message, fileName: i.lead.fileName };
  await sendOnce({ key: `enquiry-shop:${i.lead._id}`, kind: "enquiry-shop", to: orderNotifyAddress(env), mail: enquiryMail({ ...base, audience: "shop", url: abs(`/admin/leads/${i.lead._id}/`) }), customerId: i.lead.customerId, leadId: i.lead._id, label: "New enquiry shop", href: `/admin/leads/${i.lead._id}/`, roles: ["hr", "admin"] });
  if (isEmail(i.email)) await sendOnce({ key: `enquiry-customer:${i.lead._id}`, kind: "enquiry-customer", to: i.email, mail: enquiryMail({ ...base, audience: "customer", url: abs("/") }), customerId: i.lead.customerId, leadId: i.lead._id, label: "Enquiry acknowledgement", href: `/admin/leads/${i.lead._id}/`, roles: ["hr", "admin"] });
}
