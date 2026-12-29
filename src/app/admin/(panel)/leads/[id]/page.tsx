import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, ListChecks, MessageCircle, Phone } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { DealBits, OwnerSelect, StageBar } from "@/components/admin/lead-bits";
import { Field } from "@/components/store/field";
import { ModernSelect } from "@/components/admin/modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { STAGES } from "@/core/crm";
import { amount } from "@/core/money";
import { saveDeal } from "@/server/actions/crm-contacts";
import { LinkedTasks } from "@/components/admin/linked-tasks";
import { Timeline } from "@/components/admin/timeline";
import { Chip, isoDay, KV, More, Pad, Panel, Status, Top, when, Who } from "@/components/admin/ui";
import { cameFrom } from "@/core/attribution";
import { SOURCES, wait, waitTone } from "@/core/crm";
import { has } from "@/core/access";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { addNote, leadDone, replied, setFollowUp } from "@/server/actions/crm";
import { col } from "@/server/db";
import { leadTitle, safeId } from "@/server/repos/crm";
import { activities, customers, leads, listStaff } from "@/server/repos/people";
import { getSettings } from "@/server/cached";
import { pageRole } from "@/server/staff";
import { DueFields } from "@/components/ui/date-field";
export const metadata = { title: "Pipeline lead" };
export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("hr", "sales"), _id = safeId((await params).id), l = _id && (await leads().findOne({ _id })); if (!l || (s.own && l.ownerId !== s.id)) notFound();
  const id = String(l._id), [c, acts, everyone, orders, quotes, invoices, chat, set] = await Promise.all([customers().findOne({ _id: l.customerId }), activities().find({ customerId: l.customerId }).sort({ at: -1 }).limit(60).toArray(), listStaff(true), col<any>("orders").find({ customerId: l.customerId }, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), col<any>("quotes").find({ customerId: l.customerId }, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), col<any>("invoices").find({ customerId: l.customerId }, { projection: { no: 1, status: 1 } }).sort({ createdAt: -1 }).limit(8).toArray(), col<any>("conversations").findOne({ customerId: l.customerId }, { projection: { _id: 1 } }), getSettings()]);
  const who = Object.fromEntries(everyone.map((x) => [x.id, x.name])) as Record<string, string>, staff = everyone.filter((x) => x.active && x.roles.some((r) => r === "sales" || r === "hr" || r === "admin"));
  const linkedOrder = l.orderId ? orders.find((o: any) => String(o._id) === String(l.orderId)) : null, doc = (kind: string, path: string, list: any[], ok: boolean) => list.map((d) => { const linked = kind === "Order" && l.orderId && String(d._id) === String(l.orderId); return <li key={kind + d.no} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="flex min-w-0 flex-wrap items-center gap-1.5">{ok ? <Link href={`/admin/${path}/${d._id}/`} className="inline-flex min-h-9 items-center font-medium break-words underline underline-offset-3">{kind} {d.no}</Link> : <span className="break-words">{kind} {d.no}</span>}{linked && <Chip t="Linked — same checkout" k="b" />}</span><Status s={d.status} /></li>; }), docs = [...doc("Order", "orders", orders, has(s.roles, ["orders", "accounts"])), ...doc("Quotation", "quotes", quotes, true), ...doc("Invoice", "invoices", invoices, has(s.roles, ["accounts"]))];
  return <><Top title={leadTitle(l)} sub={<span className="flex flex-wrap items-center gap-1.5"><span className="min-w-0 break-words">{l.summary}</span><Chip t={SOURCES[l.source]} />{linkedOrder && <Chip t={`Linked order ${linkedOrder.no}`} k="b" />}{!l.ownerId && (has(s.roles, ["hr"]) ? <Link href="/admin/lead-desk/" className="font-semibold underline underline-offset-3">No owner — on Lead desk</Link> : <Chip t="No owner yet" k="a" />)}{l.waitingSince && <Chip k={waitTone(l.waitingSince, set.replyMinutes)} t={`Waiting ${wait(l.waitingSince)}`} />}</span>}>{chat ? <Link href={`/admin/inbox/${chat._id}/`} className="btn btn-wa"><MessageCircle size={18} aria-hidden />Open WhatsApp chat</Link> : <a href={waLink(l.phone, `Hello ${l.name}, this is ${s.name} from Lock Shield Cart.`)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />WhatsApp</a>}<Link href={`/admin/quotes/new/?lead=${id}`} className="btn btn-soft"><FileText size={18} aria-hidden />Create quotation</Link><Link href={`/admin/tasks/new/?type=lead&id=${id}`} className="btn btn-soft"><ListChecks size={18} aria-hidden />Assign task</Link></Top>
    <StageBar id={id} stage={l.stage} />
    <div className="grid items-start gap-3 xl:grid-cols-[1.5fr_1fr]"><div className="flex min-w-0 flex-col gap-3">
      {l.waitingSince && <Panel className="bg-warnt"><div className="flex flex-wrap items-center justify-between gap-3 px-4.5 py-3"><span className="font-medium">Have you answered this customer?</span><span className="flex flex-wrap gap-2">{["WhatsApp", "Phone call", "Email"].map((h) => <ActButton key={h} action={replied.bind(null, id)} data={{ how: h }}>{h === "WhatsApp" ? "Yes, on WhatsApp" : h === "Email" ? "By email" : "By phone"}</ActButton>)}<ActButton action={leadDone.bind(null, id)} className="btn" ask={{ title: "No reply needed?", text: "This customer leaves the waiting list. The lead stays open.", yes: "No reply needed", no: "Keep waiting" }}>No reply needed</ActButton></span></div></Panel>}
      {(l.message || l.fileKey) && <Panel title="What they sent"><Pad>{l.message && <p className="break-words whitespace-pre-line">{l.message}</p>}{l.fileKey && <a href={`/admin/file/?lead=${id}`} className="btn btn-soft mt-3.5 max-w-full"><FileText size={18} aria-hidden className="shrink-0" /><span className="truncate">{l.fileName || "Open file"}</span></a>}</Pad></Panel>}
      <Panel title="Everything that happened"><ActForm action={addNote.bind(null, String(l.customerId), id)} reset className="flex flex-wrap items-end gap-2.5 px-4.5 pb-4"><label className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1.5 text-sm font-medium">Add a note<input name="text" placeholder="Only staff can see this" className="input" /></label><button className="btn btn-tint min-h-12">Save note</button></ActForm><Timeline items={acts} /></Panel></div>
      <div className="flex min-w-0 flex-col gap-3"><Panel title="Customer" more={<More href={`/admin/customers/${l.customerId}/`}>Open</More>}><Pad><KV items={[["Contact", l.name], ["Phone", <a key="p" href={`tel:${l.phone}`} className="-my-1.5 inline-flex min-h-9 items-center inline-flex items-center gap-1.5 font-medium underline underline-offset-3"><Phone size={15} aria-hidden />{showPhone(l.phone)}</a>], ["Email", c?.email], ["Emirate", c?.emirate], ["TRN", c?.trn], ["Source", SOURCES[l.source]], ["Came from", cameFrom(l.attribution)], ["First page", l.attribution.landing], ["Received", when(l.createdAt)], ["First reply", l.firstReplyMin === null ? null : `in ${wait(new Date(Date.now() - l.firstReplyMin * 60_000))}`], ["Lost because", l.lostReason]]} /></Pad></Panel>
        <Panel title="Owner"><Pad>{has(s.roles, ["hr"]) ? <OwnerSelect id={id} ownerId={l.ownerId} staff={staff.map((x) => ({ id: x.id, name: x.name + (x.off ? " (off)" : "") }))} /> : <Who name={l.ownerId ? who[l.ownerId] : null} />}<p className="mt-2 text-sm break-words text-mut">The owner follows this lead, its customer and WhatsApp chat together.</p></Pad></Panel>
        <Panel title="Deal"><Pad>
          <DealBits dealValueFils={l.dealValueFils} probability={l.probability} expectedCloseAt={l.expectedCloseAt} pipelineStage={l.pipelineStage} />
          <ActForm action={saveDeal.bind(null, id)} className="mt-2 grid gap-3.5">
            <Field name="dealValue" label="Deal value (AED)" optional inputMode="decimal" defaultValue={l.dealValueFils ? amount(l.dealValueFils) : ""} hint="Empty means no value set yet" />
            <Field name="probability" label="Chance of winning (%)" optional type="number" min={0} max={100} step={1} defaultValue={l.probability ?? ""} />
            <Field name="expectedClose" label="Expected close" optional type="date" defaultValue={isoDay(l.expectedCloseAt)} hint="For open leads this cannot be in the past" />
            <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Pipeline stage shown on the board</span><ModernSelect ariaLabel="Pipeline stage shown on the board" name="pipelineStage" defaultValue={l.pipelineStage ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: `Same as main stage (${l.stage})`, hint: "Default" }, ...STAGES.map((x) => ({ value: x, label: cap(x) })), ...(set.crmStages ?? []).filter((x) => !(STAGES as readonly string[]).includes(x)).map((x) => ({ value: x, label: cap(x), hint: "Extra stage" }))]} /></div>
            <p className="text-sm text-mut">The main stage above ({l.stage}) still drives reports. Extra stages are labels for the board; add them in Settings.</p>
            <button className="btn btn-red justify-self-start">Save deal</button>
          </ActForm></Pad></Panel>
        <Panel title="Next follow-up"><Pad><ActForm action={setFollowUp.bind(null, id)} className="flex flex-wrap items-end gap-2.5"><DueFields small dateWrap="flex-[1_1_10rem]" timeWrap="flex-[1_1_7rem]" defaultDate={isoDay(l.followUpAt)} defaultTime={l.followUpAt ? new Date(l.followUpAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dubai" }) : "09:00"} /><button className="btn btn-soft min-h-12">Set</button></ActForm></Pad></Panel>
        {docs.length > 0 && <Panel title="Documents"><Pad><ul className="flex flex-col gap-1.5">{docs}</ul></Pad></Panel>}<LinkedTasks type="lead" id={id} /></div></div></>;
}
