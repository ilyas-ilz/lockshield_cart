import Link from "@/components/link";
import { notFound } from "next/navigation";
import { FileText, ListChecks, MessageCircle, Phone } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { DealBits, OwnerSelect, StageBar } from "@/components/admin/lead-bits";
import { Field } from "@/components/store/field";
import { ModernSelect } from "@/components/admin/modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { STAGES } from "@/core/crm";
import { aed, amount } from "@/core/money";
import { saveDeal } from "@/server/actions/crm-contacts";
import { LinkedTasks } from "@/components/admin/linked-tasks";
import { Timeline } from "@/components/admin/timeline";
import { Next, SaleLine } from "@/components/admin/sale-line";
import { Chip, date, Fold, isoDay, KV, More, Pad, Panel, Status, Top, Two, when, Who } from "@/components/admin/ui";
import { cameFrom } from "@/core/attribution";
import { SOURCES, wait, waitTone } from "@/core/crm";
import { has } from "@/core/access";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { addNote, leadDone, replied, setFollowUp } from "@/server/actions/crm";
import { releaseLead, spamLead } from "@/server/actions/spam";
import { col } from "@/server/db";
import { leadTitle, safeId } from "@/server/repos/crm";
import { journey } from "@/server/repos/journey";
import { activities, customers, leads, listStaff } from "@/server/repos/people";
import { getSettings } from "@/server/cached";
import { pageRole } from "@/server/staff";
import { DueFields } from "@/components/ui/date-field";
export const metadata = { title: "Enquiry" };
export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("hr", "sales"), _id = safeId((await params).id), l = _id && (await leads().findOne({ _id })); if (!l || (s.own && l.ownerId !== s.id)) notFound();
  /* A salesperson who has this enquiry but not the customer sees only what belongs to the enquiry. */
  const id = String(l._id), c = await customers().findOne({ _id: l.customerId }), only = s.own && c?.ownerId !== s.id, of = only ? { leadId: l._id } : { customerId: l.customerId };
  const [acts, everyone, orders, quotes, invoices, chat, set, steps] = await Promise.all([activities().find(of).sort({ at: -1 }).limit(60).toArray(), listStaff(true), col<any>("orders").find(only ? { _id: l.orderId } : of, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), col<any>("quotes").find(only ? { ...of, ownerId: s.id } : of, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), only ? [] : col<any>("invoices").find(of, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), col<any>("conversations").findOne({ customerId: l.customerId, ...(s.own && { ownerId: s.id }) }, { projection: { _id: 1 } }), getSettings(), journey(s, "enquiry", { lead: l })]);
  const who = Object.fromEntries(everyone.map((x) => [x.id, x.name])) as Record<string, string>, staff = everyone.filter((x) => x.active && x.roles.some((r) => r === "sales" || r === "hr" || r === "admin"));
  const linkedOrder = l.orderId ? orders.find((o: any) => String(o._id) === String(l.orderId)) : null, doc = (kind: string, path: string, list: any[], ok: boolean) => list.map((d) => { const linked = kind === "Order" && l.orderId && String(d._id) === String(l.orderId); return <li key={kind + d.no} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="flex min-w-0 flex-wrap items-center gap-1.5">{ok ? <Link href={`/admin/${path}/${d._id}/`} className="inline-flex min-h-9 items-center font-medium break-words underline underline-offset-3">{kind} {d.no}</Link> : <span className="break-words">{kind} {d.no}</span>}{linked && <Chip t="Same checkout" k="b" />}</span><Status s={d.status} /></li>; }), docs = [...doc("Order", "orders", orders, has(s.roles, ["orders", "accounts"])), ...doc("Quotation", "quotes", quotes, true), ...doc("Invoice", "invoices", invoices, has(s.roles, ["accounts"]))];
  const open = l.stage !== "Won" && l.stage !== "Lost", lastQuote = quotes[0], late = l.followUpAt && new Date(l.followUpAt) < new Date(), hr = has(s.roles, ["hr"]);
  const quote = <Link href={`/admin/quotes/new/?lead=${id}`} className={open && !l.waitingSince && !lastQuote && l.ownerId ? "btn btn-red" : "btn btn-soft"}><FileText size={18} aria-hidden />Create quotation</Link>;
  const next = l.waitingSince ? <Next k={waitTone(l.waitingSince, set.replyMinutes) === "r" ? "r" : "a"} say={`${l.name} has waited ${wait(l.waitingSince)}. Have you answered?`}>{["WhatsApp", "Phone call", "Email"].map((h) => <ActButton key={h} action={replied.bind(null, id)} data={{ how: h }}>{h === "WhatsApp" ? "Yes, on WhatsApp" : h === "Email" ? "By email" : "By phone"}</ActButton>)}<ActButton action={leadDone.bind(null, id)} className="btn" ask={{ title: "No reply needed?", text: "This customer leaves the waiting list. The enquiry stays open.", yes: "No reply needed", no: "Keep waiting" }}>No reply needed</ActButton></Next>
    : l.stage === "Lost" ? <Next k="n" say={`Lost${l.lostReason ? `: ${l.lostReason}` : ""}. Choose another stage below to open it again.`} /> : linkedOrder ? <Next k={l.stage === "Won" ? "g" : "b"} say={`This customer ordered. The sale goes on in order ${linkedOrder.no}.`}>{has(s.roles, ["orders", "accounts"]) && <Link href={`/admin/orders/${linkedOrder._id}/`} className="btn btn-red">Open order</Link>}</Next>
    : l.stage === "Won" ? <Next k="g" say="Won. Well done." /> : !l.ownerId ? <Next k="a" say="Nobody looks after this enquiry yet. Give it to a salesperson first.">{hr && <Link href="/admin/lead-desk/" className="btn btn-soft">Enquiries without an owner</Link>}</Next>
    : late ? <Next k="r" say={`You wanted to follow up on ${date(l.followUpAt)}. Call or write now.`}><a href={`tel:${l.phone}`} className="btn btn-red"><Phone size={18} aria-hidden />Call now</a></Next>
    : lastQuote ? <Next k="a" say={`Quotation ${lastQuote.no} is ${String(lastQuote.status).toLowerCase()}. Ask the customer about it.`}><Link href={`/admin/quotes/${lastQuote._id}/`} className="btn btn-red">Open quotation</Link></Next>
    : <Next say="Find out what they need, then send them a price.">{quote}</Next>;
  return <><Top title={leadTitle(l)} sub={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="min-w-0 break-words">{l.summary}</span><Status s={l.stage} /></span>}>{chat ? <Link href={`/admin/inbox/${chat._id}/`} className="btn btn-wa"><MessageCircle size={18} aria-hidden />Open WhatsApp chat</Link> : <a href={waLink(l.phone, `Hello ${l.name}, this is ${s.name} from Lock Shield Cart.`)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />WhatsApp</a>}{!(open && !l.waitingSince && !lastQuote && l.ownerId && !late && !linkedOrder) && quote}<Link href={`/admin/tasks/new/?type=lead&id=${id}`} className="btn btn-soft"><ListChecks size={18} aria-hidden />Assign task</Link></Top>
    {l.spam?.held && <Panel title="Possible spam — held"><Pad><p className="text-sm">Score {l.spam.score}: {l.spam.reasons.join(", ")}. No email, automation or desk alert was sent. Release it if it is a real customer, or mark it as spam to close it.</p><div className="mt-3 flex flex-wrap gap-2"><ActButton action={releaseLead.bind(null, id)} className="btn btn-red">Release enquiry</ActButton><ActButton action={spamLead.bind(null, id)} ask={{ title: "Mark as spam?", text: "This enquiry closes as not a real enquiry.", yes: "Mark as spam", no: "Keep", danger: true }} className="btn btn-soft">Mark as spam</ActButton></div></Pad></Panel>}
    <SaleLine steps={steps}>{next}</SaleLine>
    <Two side={<>
        <Panel title="Stage"><Pad><StageBar id={id} stage={l.stage} /></Pad></Panel>
        <Panel title="Customer" more={<More href={`/admin/customers/${l.customerId}/`}>Open</More>}><Pad><KV items={[["Contact", l.name], ["Phone", <a key="p" href={`tel:${l.phone}`} className="-my-1.5 inline-flex min-h-9 items-center gap-1.5 font-medium underline underline-offset-3"><Phone size={15} aria-hidden />{showPhone(l.phone)}</a>], ["Email", c?.email], ["Emirate", c?.emirate], ["TRN", c?.trn], ["Source", SOURCES[l.source]], ["Came from", cameFrom(l.attribution)], ["First page", l.attribution.landing], ["Received", when(l.createdAt)], ["First reply", l.firstReplyMin === null ? null : `in ${wait(new Date(Date.now() - l.firstReplyMin * 60_000))}`], ["Lost because", l.lostReason]]} /></Pad></Panel>
        {hr ? <Fold title="Owner" now={l.ownerId ? who[l.ownerId] : "Nobody yet"} open={!l.ownerId}><Pad className="!pt-3"><OwnerSelect id={id} ownerId={l.ownerId} staff={staff.map((x) => ({ id: x.id, name: x.name + (x.off ? " (off)" : "") }))} /><p className="mt-2 text-sm break-words text-mut">The owner looks after this enquiry, its customer and the WhatsApp chat together.</p></Pad></Fold> : <Panel title="Owner"><Pad><Who name={l.ownerId ? who[l.ownerId] : null} /></Pad></Panel>}
        <Fold title="Deal value" now={l.dealValueFils ? `${aed(l.dealValueFils)}${l.probability != null ? `, ${l.probability}% chance` : ""}` : "Not set"}><Pad className="!pt-3">
          <DealBits dealValueFils={l.dealValueFils} probability={l.probability} expectedCloseAt={l.expectedCloseAt} pipelineStage={l.pipelineStage} />
          <ActForm action={saveDeal.bind(null, id)} className="mt-2 grid gap-3.5">
            <Field name="dealValue" label="Deal value (AED)" optional inputMode="decimal" defaultValue={l.dealValueFils ? amount(l.dealValueFils) : ""} />
            <Field name="probability" label="Chance of winning (%)" optional type="number" min={0} max={100} step={1} defaultValue={l.probability ?? ""} />
            <Field name="expectedClose" label="Expected close" optional type="date" defaultValue={isoDay(l.expectedCloseAt)} />
            <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Column on the board</span><ModernSelect ariaLabel="Column on the board" name="pipelineStage" defaultValue={l.pipelineStage ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: `Same as the stage (${l.stage})`, hint: "Usual" }, ...STAGES.map((x) => ({ value: x, label: cap(x) })), ...(set.crmStages ?? []).filter((x) => !(STAGES as readonly string[]).includes(x)).map((x) => ({ value: x, label: cap(x), hint: "Extra column" }))]} /></div>
            <p className="text-sm text-mut">Reports always use the stage. Extra columns are added in Settings.</p>
            <button className="btn btn-tint">Save deal</button>
          </ActForm></Pad></Fold></>}>
      {(l.message || l.fileKey) && <Panel title="What they sent"><Pad>{l.message && <p className="break-words whitespace-pre-line">{l.message}</p>}{l.fileKey && <a href={`/admin/file/?lead=${id}`} className="btn btn-soft mt-3.5 max-w-full"><FileText size={18} aria-hidden className="shrink-0" /><span className="truncate">{l.fileName || "Open file"}</span></a>}</Pad></Panel>}
      {docs.length > 0 && <Panel title="Quotations, orders and invoices"><Pad><ul className="flex flex-col gap-1">{docs}</ul></Pad></Panel>}
      <Panel title="Next follow-up"><Pad><ActForm action={setFollowUp.bind(null, id)} className="grid grid-cols-2 items-end gap-2.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto]"><DueFields small defaultDate={isoDay(l.followUpAt)} defaultTime={l.followUpAt ? new Date(l.followUpAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" }) : "09:00"} /><button className="btn btn-soft max-sm:col-span-full">Remind me then</button></ActForm></Pad></Panel>
      <LinkedTasks type="lead" id={id} className="max-xl:order-last" />
      <Panel title="Everything that happened" className="max-xl:order-last"><ActForm action={addNote.bind(null, String(l.customerId), id)} reset className="flex items-end gap-2.5 px-4 pb-4"><label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">Add a note<input name="text" placeholder="Only staff can see this" className="input" /></label><button className="btn btn-tint min-h-12 lg:min-h-11">Save note</button></ActForm><Timeline items={acts} /></Panel></Two></>;
}
