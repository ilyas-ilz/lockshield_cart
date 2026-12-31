import { has } from "@/core/access";
import { payState } from "@/core/invoice";
import { saleSteps, type Step, type StepKey } from "@/core/journey";
import type { Invoice, Lead, Order, Quote } from "../crm-types";
import type { Staff } from "../staff";
import { invoices } from "./invoices";
import { orders } from "./orders";
import { leads } from "./people";
import { quotes } from "./quotes";
export type LinkedStep = Step & { href?: string; here?: boolean };
/** Finds the other papers of the same sale, and links the ones this person may open. */
export async function journey(s: Staff, here: StepKey, k: { lead?: Lead; quote?: Quote; order?: Order; invoice?: Invoice }): Promise<LinkedStep[]> {
  let { lead = null, quote = null, order = null } = k as { lead?: Lead | null; quote?: Quote | null; order?: Order | null };
  const orderId = k.invoice?.orderId ?? quote?.orderId ?? lead?.orderId; order ??= orderId ? await orders().findOne({ _id: orderId }) : null;
  const leadId = order?.leadId ?? quote?.leadId; [lead, quote] = await Promise.all([lead ?? (leadId ? leads().findOne({ _id: leadId }) : null), quote ?? (order ? quotes().findOne({ orderId: order._id }) : lead ? quotes().findOne({ leadId: lead._id }, { sort: { createdAt: -1 } }) : null)]);
  const inv = k.invoice ?? (order ? (await invoices().find({ orderId: order._id, creditOf: null }).sort({ createdAt: -1 }).limit(5).toArray()).sort((a, b) => Number(a.status === "Credited") - Number(b.status === "Credited"))[0] : undefined);
  const mine = (x: { ownerId: string | null }) => !s.own || x.ownerId === s.id, at: Partial<Record<StepKey, string>> = {};
  if (lead && has(s.roles, ["hr", "sales"]) && mine(lead)) at.enquiry = `/admin/leads/${lead._id}/`; if (quote && has(s.roles, ["hr", "sales", "orders"]) && mine(quote)) at.quotation = `/admin/quotes/${quote._id}/`;
  if (order && has(s.roles, ["orders", "accounts"])) at.order = at.delivery = `/admin/orders/${order._id}/`; if (inv && has(s.roles, ["accounts"])) at.invoice = at.payment = `/admin/invoices/${inv._id}/`;
  return saleSteps({ lead, quote, order, invoice: inv ? { state: payState(inv), no: inv.officialNo ?? inv.no } : null }).map((x) => ({ ...x, href: at[x.key], here: x.key === here }));
}
