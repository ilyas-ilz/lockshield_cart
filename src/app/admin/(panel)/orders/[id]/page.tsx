import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, FileText, MessageCircle, Printer } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { LinesView, TotalsView } from "@/components/admin/docs";
import { LineEditor } from "@/components/admin/line-editor";
import { LinkedTasks } from "@/components/admin/linked-tasks";
import { date, isoDay, KV, More, Pad, Panel, Status, Top, when, Who } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import type { Ask } from "@/components/ui/confirm";
import { DateField } from "@/components/ui/date-field";
import { has } from "@/core/access";
import { todayDubai } from "@/core/dates";
import { nextStatus } from "@/core/crm";
import { paidFils } from "@/core/invoice";
import { aed } from "@/core/money";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { orderInvoice, orderStatus, saveOrder } from "@/server/actions/sales";
import { names, safeId } from "@/server/repos/crm";
import { invoices } from "@/server/repos/invoices";
import { orders, readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Order" };
const CHECKS = ["Stock checked for every line", "Delivery date agreed", "Payment method agreed"], WORD: Record<string, string> = { Confirmed: "Confirm order", Preparing: "Start preparing", Delivered: "Mark delivered" };
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("orders", "accounts"), _id = safeId((await params).id), o = _id && (await orders().findOne({ _id })); if (!o) notFound();
  const id = String(o._id), acc = has(s.roles, ["accounts"]), open = o.status !== "Delivered" && o.status !== "Cancelled", can = has(s.roles, ["orders"]), edit = can && open, [set, who, inv] = await Promise.all([readSettings(), names(), invoices().find({ orderId: o._id }).toArray()]), paid = paidFils(o.payments), to = nextStatus(o.status).find((n) => n !== "Cancelled");
  const asks: Record<string, Ask> = { Confirmed: { title: `Confirm order ${o.no}?`, text: "Your changes are saved first. After this, the items and prices can no longer be changed, and the lead counts as won.", yes: "Confirm order", no: "Not yet" }, Delivered: { title: "Mark as delivered?", text: "Do this only when the customer has everything. The order is then closed.", yes: "Yes, delivered", no: "Not yet" } };
  const body = <div className="flex flex-col gap-3 xl:grid xl:grid-cols-[1.8fr_1fr] xl:items-start"><div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-3">
      <Panel title="Items">{edit && o.status === "New" ? <LineEditor lines={o.lines} vatBps={set.vatBps} vatIn={set.pricesIncludeVat} delivery={o.totals.deliveryFils === null ? "To be agreed" : o.totals.deliveryFils ? aed(o.totals.deliveryFils) : "Free"} /> : <><LinesView lines={o.lines} /><TotalsView t={o.totals} vatBps={set.vatBps} /></>}</Panel>
      <Panel title="History" className="max-xl:order-last"><ol>{[...o.history].reverse().map((h, i) => <li key={i} className="flex justify-between gap-4 border-t border-line px-4.5 py-2"><span>{h.text}<span className="text-sm text-mut">, {h.by}</span></span><span className="text-sm whitespace-nowrap text-mut">{when(h.at)}</span></li>)}</ol></Panel></div>
    <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-3">
      <Panel title={o.status === "New" ? "Check, then confirm" : open ? "Delivery and payment" : "Delivery"}><Pad>{edit ? <div className="grid gap-3"><div className="grid">{CHECKS.map((c) => <label key={c} className="flex min-h-10 items-center gap-3"><input type="checkbox" name="check" value={c} defaultChecked={o.checks.includes(c)} className="check" />{c}</label>)}</div><div className="grid gap-3 sm:grid-cols-2"><DateField small label="Delivery date" name="delivery" defaultValue={isoDay(o.deliveryAt)} min={todayDubai()} /><Field name="method" label="Payment" options={["Not agreed yet", "Cash on delivery", "Bank transfer", "Cheque", "Card machine"]} defaultValue={o.paymentMethod || "Not agreed yet"} /></div>{o.totals.needsQuote && <p className="font-medium text-warn">Some items have no price. Add the prices first.</p>}<div className="flex flex-wrap gap-2">{to && <button name="to" value={to} className="btn btn-red flex-auto"><Check size={18} aria-hidden />{WORD[to]}</button>}<button className="btn btn-soft flex-auto">Save</button></div></div>
        : <KV items={[["Checked", o.checks.join(", ")], ["Delivery date", o.deliveryAt ? date(o.deliveryAt) : "Not set"], ["Payment", o.paymentMethod || "Not agreed yet"]]} />}</Pad></Panel>
      <Panel title="Customer" more={<More href={`/admin/customers/${o.customerId}/`}>Open</More>}><Pad><KV items={[["Name", o.contact.name], ["Phone", <a key="p" href={`tel:${o.contact.phone}`} className="-my-1.5 inline-flex min-h-9 items-center font-medium underline">{showPhone(o.contact.phone)}</a>], ["Email", o.contact.email], ["Emirate", o.contact.emirate], ["Note", o.contact.notes], ["Handled by", <Who key="w" name={o.handlerId ? who[o.handlerId] : null} />], ...(edit ? [] : [["Address", o.contact.address], ["Company", o.contact.company], ["TRN", o.contact.trn]] as [string, string][])]} />{edit && <div className="mt-3 grid gap-3"><Field name="address" label="Delivery address" defaultValue={o.contact.address} /><div className="grid gap-3 sm:grid-cols-2"><Field name="company" label="Company" optional defaultValue={o.contact.company} /><Field name="trn" label="TRN" optional defaultValue={o.contact.trn} /></div></div>}</Pad></Panel>
      <Panel title="Money"><Pad><KV items={[["Total", o.totals.needsQuote ? "Price needed" : aed(o.totals.totalFils)], ["Received", aed(paid)], ["Open", aed(Math.max(0, o.totals.totalFils - paid))], ...inv.map((i) => [i.creditOf ? "Credit note" : "Invoice", acc ? <Link key={i.no} href={`/admin/invoices/${i._id}/`} className="font-medium underline">{i.officialNo ?? i.no}</Link> : i.officialNo ?? i.no] as [string, React.ReactNode])]} /></Pad></Panel><LinkedTasks type="order" id={id} /></div></div>;
  return <><Top title={`Order ${o.no}`} sub={<>{o.contact.company || o.contact.name}, placed {when(o.createdAt)} <Status s={o.status} /></>}>{can && o.status === "Cancelled" && <ActButton action={orderStatus.bind(null, id, o.version)} data={{ to: "New" }} className="btn btn-red" ask={{ title: "Open this order again?", text: "It goes back to New, and the items can be changed.", yes: "Open again", no: "Leave it" }}>Open again</ActButton>}<a href={waLink(o.contact.phone, `Hello ${o.contact.name}, this is ${s.name} from Lock Shield Cart about your order ${o.no}.`)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />Message customer</a>{acc && o.status !== "Cancelled" && <ActButton action={orderInvoice.bind(null, id)}><FileText size={18} aria-hidden />{inv.some((i) => i.status !== "Credited" && !i.creditOf) ? "Open invoice" : "Prepare invoice"}</ActButton>}<a href={`/admin/print/order/${id}/`} target="_blank" className="btn btn-soft"><Printer size={18} aria-hidden />Print</a>{edit && <ActButton action={orderStatus.bind(null, id, o.version)} data={{ to: "Cancelled" }} ask={{ title: `Cancel order ${o.no}?`, text: "The customer sees that it is cancelled. You can open it again later.", yes: "Cancel order", no: "Keep order", danger: true }} className="btn text-bad hover:bg-redt">Cancel order</ActButton>}</Top>
    {edit ? <ActForm key={o.version} action={saveOrder.bind(null, id, o.version)} asks={asks}>{body}</ActForm> : body}</>;
}
