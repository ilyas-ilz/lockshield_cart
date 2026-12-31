import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, MessageCircle } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { LinesView, TotalsView } from "@/components/admin/docs";
import { LineEditor } from "@/components/admin/line-editor";
import { Next, SaleLine } from "@/components/admin/sale-line";
import { date, Foot, KV, More, Note, Pad, Panel, Status, Top, Two, when, Who } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { has } from "@/core/access";
import { aed } from "@/core/money";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { quoteEmail, quoteStatus, quoteToOrder, saveQuote } from "@/server/actions/sales";
import { names, safeId } from "@/server/repos/crm";
import { journey } from "@/server/repos/journey";
import { readSettings } from "@/server/repos/orders";
import { quotes } from "@/server/repos/quotes";
import { abs } from "@/server/seo";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Quotation" };
export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("hr", "sales", "orders"), _id = safeId((await params).id), q = _id && (await quotes().findOne({ _id })); if (!q || (s.own && q.ownerId !== s.id)) notFound(); const id = String(q._id), [set, who, steps] = await Promise.all([readSettings(), names(), journey(s, "quotation", { quote: q })]), ready = !!(set.legalName && set.trn), url = abs(`/quote/${q.token}/`), days = Math.max(1, Math.round((+new Date(q.validUntil) - Date.now()) / 86_400_000));
  const late = q.status === "Sent" && q.validUntil < new Date(), send = ready && q.status !== "Draft" && <><a href={waLink(q.contact.phone, `Hello ${q.contact.name}, here is your quotation ${q.no} from Lock Shield Cart, total ${aed(q.totals.totalFils)}. Valid until ${date(q.validUntil)}.\n${url}`)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />Send on WhatsApp</a>{q.contact.email && <ActButton action={quoteEmail.bind(null, id)} ask={{ title: "Email this quotation?", text: `Quotation ${q.no} goes to ${q.contact.email} with the customer link.`, yes: "Email quotation", no: "Cancel" }} className="btn btn-soft"><Mail size={18} aria-hidden />Email quotation</ActButton>}</>;
  const yes = q.status !== "Accepted" && <ActButton action={quoteToOrder.bind(null, id)} ask={{ title: "Make the order now?", text: "The quotation is marked as accepted and an order is created.", yes: "Make the order", no: "Not yet" }} className={q.status === "Sent" ? "btn btn-red" : "btn btn-soft"}>Customer accepted</ActButton>;
  const next = q.status === "Draft" ? <Next say="Check the items and prices. Then mark it as sent, so the customer’s link starts working.">{yes}<ActButton action={quoteStatus.bind(null, id)} data={{ to: "Sent" }} ask={{ title: "Mark as sent?", text: "The customer link starts working after this.", yes: "Mark as sent", no: "Not yet" }} className="btn btn-red">Mark as sent</ActButton></Next>
    : q.status === "Sent" ? <Next k={late ? "r" : "a"} say={late ? "The time to accept is over. Save it as a new revision to give it new days, or enter the answer." : `Waiting for the customer’s answer, until ${date(q.validUntil)}. Send the link, or enter what they said.`}>{send}<ActButton action={quoteStatus.bind(null, id)} data={{ to: "Declined" }} ask={{ title: "Mark as declined?", text: "The customer can no longer accept this quotation.", yes: "Mark as declined", no: "Keep it open", danger: true }} className="btn btn-soft">Customer declined</ActButton>{yes}</Next>
    : q.status === "Accepted" ? <Next k="g" say={q.orderId ? has(s.roles, ["orders"]) ? "Accepted. The sale goes on in the order." : "Accepted. The orders team takes it from here." : "Accepted."}>{send}{q.orderId && has(s.roles, ["orders"]) && <Link href={`/admin/orders/${q.orderId}/`} className="btn btn-red">Open order</Link>}</Next>
    : <Next k="n" say="The customer declined. Change the prices and save a new revision to try again.">{send}{yes}</Next>;
  return <><Top title={`Quotation ${q.no}`} sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span>{q.contact.company || q.contact.name}{q.revision > 1 && `, revision ${q.revision}`}</span><Status s={q.status} /></span>}>{ready && q.status !== "Draft" && <a href={url} target="_blank" className="btn btn-soft"><ExternalLink size={18} aria-hidden />Customer view</a>}</Top>
    {!ready && <Note>The customer’s copy stays off until an admin adds the legal company name and TRN in Settings.{s.roles.includes("admin") && <> <Link href="/admin/settings/" className="font-semibold underline">Open Settings</Link></>}</Note>}
    <SaleLine steps={steps}>{next}</SaleLine>
    <Two side={<><Panel title="Customer" more={<More href={`/admin/customers/${q.customerId}/`}>Open</More>}><Pad><KV items={[["Name", q.contact.name], ["Phone", <a key="p" href={`tel:${q.contact.phone}`} className="-my-1.5 inline-flex min-h-9 items-center font-medium underline">{showPhone(q.contact.phone)}</a>], ["Email", q.contact.email], ["TRN", q.contact.trn],  ["Prepared by", <Who key="w" name={who[q.ownerId]} />], ["Valid until", date(q.validUntil)], ["Order", q.orderId ? has(s.roles, ["orders"]) ? <More key="o" href={`/admin/orders/${q.orderId}/`}>Open order</More> : "Created" : null]]} /></Pad></Panel>{q.earlier.length > 0 && <Panel title="Earlier versions"><ul>{[...q.earlier].reverse().map((e) => <li key={e.revision} className="border-t border-line px-4 py-2.5"><details><summary className="flex min-h-9 items-center justify-between gap-3"><span>Revision {e.revision}, {when(e.at)}</span><strong>{aed(e.totals.totalFils)}</strong></summary><ul className="mt-2 text-sm text-mut">{e.lines.map((l, i) => <li key={i}>{l.qty} x {l.name}</li>)}</ul></details></li>)}</ul></Panel>}</>}>
      {q.status === "Accepted" ? <Panel title="Items"><LinesView lines={q.lines} /><TotalsView t={q.totals} vatBps={set.vatBps} /></Panel> : <ActForm key={q.version} action={saveQuote.bind(null, id)} className="stack"><input type="hidden" name="version" value={q.version} /><Panel title="Items" className="!overflow-visible"><LineEditor lines={q.lines} vatBps={set.vatBps} vatIn={set.pricesIncludeVat} /></Panel><Panel title="Terms"><Pad className="grid gap-4 md:grid-cols-[10rem_1fr]"><Field name="days" label="Valid for days" inputMode="numeric" defaultValue={String(days)} /><Field name="terms" label="Terms" area defaultValue={q.terms} /></Pad></Panel><Foot><button className="btn btn-tint">{q.status === "Draft" ? "Save" : "Save as a new revision"}</button></Foot></ActForm>}</Two></>;
}
