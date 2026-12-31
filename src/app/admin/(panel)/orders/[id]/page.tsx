import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Check, FileText, MessageCircle, Printer } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { LinesView, TotalsView } from "@/components/admin/docs";
import { LineEditor } from "@/components/admin/line-editor";
import { LinkedTasks } from "@/components/admin/linked-tasks";
import { Next, SaleLine } from "@/components/admin/sale-line";
import { date, Fold, isoDay, KV, More, Pad, Panel, Status, Top, Two, when, Who } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import type { Ask } from "@/components/ui/confirm";
import { DateField } from "@/components/ui/date-field";
import { has } from "@/core/access";
import { todayDubai } from "@/core/dates";
import { nextStatus } from "@/core/crm";
import { paidFils, payState } from "@/core/invoice";
import { aed } from "@/core/money";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { orderInvoice, orderStatus, saveOrder } from "@/server/actions/sales";
import { releaseOrder, spamOrder } from "@/server/actions/spam";
import { names, safeId } from "@/server/repos/crm";
import { invoices } from "@/server/repos/invoices";
import { journey } from "@/server/repos/journey";
import { orders, readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Order" };
const CHECKS = ["Stock checked for every line", "Delivery date agreed", "Payment method agreed"], WORD: Record<string, string> = { Confirmed: "Confirm order", Preparing: "Start preparing", Delivered: "Mark delivered" };
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("orders", "accounts"), _id = safeId((await params).id), o = _id && (await orders().findOne({ _id })); if (!o) notFound();
  const id = String(o._id), acc = has(s.roles, ["accounts"]), open = o.status !== "Delivered" && o.status !== "Cancelled", can = has(s.roles, ["orders"]), edit = can && open, [set, who, inv, steps] = await Promise.all([readSettings(), names(), invoices().find({ orderId: o._id }).toArray(), journey(s, o.status === "New" || o.status === "Cancelled" ? "order" : "delivery", { order: o })]), paid = paidFils(o.payments), to = nextStatus(o.status).find((n) => n !== "Cancelled");
  const asks: Record<string, Ask> = { Confirmed: { title: `Confirm order ${o.no}?`, text: "Your changes are saved first. After this, the items and prices can no longer be changed, and the enquiry counts as won.", yes: "Confirm order", no: "Not yet" }, Delivered: { title: "Mark as delivered?", text: "Do this only when the customer has everything. The order is then closed.", yes: "Yes, delivered", no: "Not yet" } };
  const live = inv.find((i) => i.status !== "Credited" && !i.creditOf), state = live && payState(live), done = o.status === "Delivered" && state === "Paid";
  const invoice = acc && o.status !== "New" && o.status !== "Cancelled" && !done && <ActButton action={orderInvoice.bind(null, id)} className={o.status === "Delivered" ? "btn btn-red" : "btn btn-soft"}><FileText size={18} aria-hidden />{live ? "Open invoice" : "Prepare invoice"}</ActButton>;
  const [tone, say]: ["b" | "a" | "g" | "n", string] = o.status === "Cancelled" ? ["n", "This order is cancelled. Nothing more to do."] : o.status === "New" ? !can ? ["n", "The orders team confirms this order first."] : o.totals.needsQuote ? ["a", "Some items have no price. Fill in the prices, then confirm the order."] : ["b", "Agree the delivery and payment with the customer, then confirm the order."]
    : o.status === "Confirmed" ? ["b", can ? "Take the items from the shelf and pack them." : "The orders team prepares this order."] : o.status === "Preparing" ? ["b", can ? "When the customer has everything, mark the order as delivered." : "The orders team delivers this order."]
    : done ? ["g", "Delivered and paid. This sale is complete."] : live ? ["a", `Delivered. Invoice ${live.officialNo ?? live.no} is ${state === "Draft" ? "still a draft" : `${state!.toLowerCase()} now`}.`] : ["b", acc ? "Delivered. Prepare the invoice now." : "Delivered. Accounts prepares the invoice."];
  const next = <Next k={tone} say={say}>{(edit && to) || invoice || (can && o.status === "Cancelled") ? <>{invoice && o.status !== "Delivered" && invoice}{edit && to && <button name="to" value={to} className="btn btn-red"><Check size={18} aria-hidden />{WORD[to]}</button>}{invoice && o.status === "Delivered" && invoice}{can && o.status === "Cancelled" && <ActButton action={orderStatus.bind(null, id, o.version)} data={{ to: "New" }} className="btn btn-red" ask={{ title: "Open this order again?", text: "It goes back to New, and the items can be changed.", yes: "Open again", no: "Leave it" }}>Open again</ActButton>}</> : null}</Next>;
  const body = <><SaleLine steps={steps}>{next}</SaleLine><Two side={<>
      <Panel title="Delivery and payment"><Pad>{edit ? <div className="grid gap-3"><div className="grid">{CHECKS.map((c) => <label key={c} className="flex min-h-10 items-center gap-3"><input type="checkbox" name="check" value={c} defaultChecked={o.checks.includes(c)} className="check" />{c}</label>)}</div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1"><DateField small label="Delivery date" name="delivery" defaultValue={isoDay(o.deliveryAt)} min={todayDubai()} /><Field name="method" label="Payment" options={["Not agreed yet", "Cash on delivery", "Bank transfer", "Cheque", "Card machine"]} defaultValue={o.paymentMethod || "Not agreed yet"} /></div><button className="btn btn-soft">Save without confirming</button></div>
        : <KV items={[["Checked", o.checks.join(", ")], ["Delivery date", o.deliveryAt ? date(o.deliveryAt) : "Not set"], ["Payment", o.paymentMethod || "Not agreed yet"]]} />}</Pad></Panel>
      <Panel title="Customer" more={<More href={`/admin/customers/${o.customerId}/`}>Open</More>}><Pad><KV items={[["Name", o.contact.name], ["Phone", <a key="p" href={`tel:${o.contact.phone}`} className="-my-1.5 inline-flex min-h-9 items-center font-medium underline">{showPhone(o.contact.phone)}</a>], ["Email", o.contact.email], ["Emirate", o.contact.emirate], ["Note", o.contact.notes], ["Handled by", <Who key="w" name={o.handlerId ? who[o.handlerId] : null} />], ...(edit ? [] : [["Address", o.contact.address], ["Company", o.contact.company], ["TRN", o.contact.trn]] as [string, string][])]} /></Pad></Panel>
      {edit && <Fold title="Address and company" now={[o.contact.address, o.contact.company].filter(Boolean).join(", ") || "No delivery address yet"} open={!o.contact.address}><Pad className="!pt-3 grid gap-3"><Field name="address" label="Delivery address" defaultValue={o.contact.address} /><div className="grid gap-3 sm:grid-cols-2"><Field name="company" label="Company" optional defaultValue={o.contact.company} /><Field name="trn" label="TRN" optional defaultValue={o.contact.trn} /></div></Pad></Fold>}</>}>
    <Panel title="Items" className="!overflow-visible">{edit && o.status === "New" ? <LineEditor lines={o.lines} vatBps={set.vatBps} vatIn={set.pricesIncludeVat} delivery={o.totals.deliveryFils === null ? "To be agreed" : o.totals.deliveryFils ? aed(o.totals.deliveryFils) : "Free"} /> : <><LinesView lines={o.lines} /><TotalsView t={o.totals} vatBps={set.vatBps} /></>}</Panel>
    <Panel title="Money"><Pad><KV items={[["Total", o.totals.needsQuote ? "Price needed" : aed(o.totals.totalFils)], ["Received", aed(paid)], ["Still open", aed(Math.max(0, o.totals.totalFils - paid))], ...inv.map((i) => [i.creditOf ? "Credit note" : "Invoice", acc ? <Link key={i.no} href={`/admin/invoices/${i._id}/`} className="font-medium underline">{i.officialNo ?? i.no}</Link> : i.officialNo ?? i.no] as [string, React.ReactNode])]} /></Pad></Panel>
    <LinkedTasks type="order" id={id} className="max-xl:order-last" />
    <Panel title="History" className="max-xl:order-last"><ol>{[...o.history].reverse().map((h, i) => <li key={i} className="flex justify-between gap-4 border-t border-line px-4 py-2"><span>{h.text}<span className="text-sm text-mut">, {h.by}</span></span><span className="text-sm whitespace-nowrap text-mut">{when(h.at)}</span></li>)}</ol></Panel></Two></>;
  return <><Top title={`Order ${o.no}`} sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>{o.contact.company || o.contact.name}, placed {when(o.createdAt)}</span><Status s={o.status} /></span>}><a href={waLink(o.contact.phone, `Hello ${o.contact.name}, this is ${s.name} from Lock Shield Cart about your order ${o.no}.`)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />Message customer</a><a href={`/admin/print/order/${id}/`} target="_blank" className="btn btn-soft"><Printer size={18} aria-hidden />Print</a>{edit && <ActButton action={orderStatus.bind(null, id, o.version)} data={{ to: "Cancelled" }} ask={{ title: `Cancel order ${o.no}?`, text: "The customer sees that it is cancelled. You can open it again later.", yes: "Cancel order", no: "Keep order", danger: true }} className="btn text-bad hover:bg-redt">Cancel order</ActButton>}</Top>
    {o.spam?.held && <Panel title="Possible spam — held"><Pad><p className="text-sm">Score {o.spam.score}: {o.spam.reasons.join(", ")}. No stock was reserved and no email or team alert was sent. Release it if it is a real customer, or mark it as spam to cancel it.</p><div className="mt-3 flex flex-wrap gap-2"><ActButton action={releaseOrder.bind(null, id)} className="btn btn-red">Release order</ActButton><ActButton action={spamOrder.bind(null, id)} ask={{ title: "Mark as spam?", text: "This order will be cancelled.", yes: "Mark as spam", no: "Keep", danger: true }} className="btn btn-soft">Mark as spam</ActButton></div></Pad></Panel>}
    {edit ? <ActForm key={o.version} action={saveOrder.bind(null, id, o.version)} asks={asks}>{body}</ActForm> : body}</>;
}
