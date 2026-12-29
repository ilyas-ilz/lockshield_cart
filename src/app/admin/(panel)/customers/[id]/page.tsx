import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { ActForm } from "@/components/admin/act";
import { MergeCustomer } from "@/components/admin/merge-customer";
import { Timeline } from "@/components/admin/timeline";
import { KV, Pad, Panel, RowLink, Status, Top, when, Who } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { aed } from "@/core/money";
import { has } from "@/core/access";
import { EMIRATES } from "@/core/crm";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { addNote, editCustomer, mergeCustomer } from "@/server/actions/crm";
import { saveCustomerCrm } from "@/server/actions/crm-contacts";
import { ConsentChip, DealBits, TagChips } from "@/components/admin/lead-bits";
import { ModernSelect } from "@/components/admin/modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { getSettings } from "@/server/cached";
import { customerDeals } from "@/server/repos/crm";
import { col } from "@/server/db";
import { names, safeId } from "@/server/repos/crm";
import { activities, customers, leads } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Customer" };
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("hr", "sales", "orders", "accounts"), _id = safeId((await params).id), c = _id && (await customers().findOne({ _id })); if (!c) notFound(); if (s.own && c.ownerId !== s.id && !(await leads().findOne({ customerId: c._id, ownerId: s.id }))) notFound();
  const id = String(c._id), w = { customerId: c._id } as any, [acts, ls, orders, quotes, invoices, who, set, deals] = await Promise.all([activities().find(w).sort({ at: -1 }).limit(100).toArray(), leads().find(w).sort({ createdAt: -1 }).limit(20).toArray(), col<any>("orders").find(w, { projection: { no: 1, status: 1, totals: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(), col<any>("quotes").find(w, { projection: { no: 1, status: 1, totals: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(), col<any>("invoices").find(w, { projection: { no: 1, status: 1, totalFils: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(), names(), getSettings(), customerDeals(c._id, s)]);
  const link = (ok: boolean, href: string, t: string, sub: string) => (ok ? <RowLink href={href} sub={sub}>{t}</RowLink> : <div><span className="font-semibold">{t}</span><div className="text-sm text-mut">{sub}</div></div>), docs = [...ls.map((l) => ({ k: "l" + l._id, n: <span key="d">{link(has(s.roles, ["hr", "sales"]) && (!s.own || l.ownerId === s.id), `/admin/leads/${l._id}/`, "Lead", l.summary)}<DealBits dealValueFils={l.dealValueFils} probability={l.probability} expectedCloseAt={l.expectedCloseAt} pipelineStage={l.pipelineStage} /></span>, st: l.stage })), ...orders.map((o) => ({ k: "o" + o._id, n: link(has(s.roles, ["orders", "accounts"]), `/admin/orders/${o._id}/`, o.no, o.totals.needsQuote ? "Price needed" : aed(o.totals.totalFils)), st: o.status })), ...quotes.map((o) => ({ k: "q" + o._id, n: link(has(s.roles, ["hr", "sales", "orders"]), `/admin/quotes/${o._id}/`, o.no, aed(o.totals.totalFils)), st: o.status })), ...invoices.map((o) => ({ k: "i" + o._id, n: link(has(s.roles, ["accounts"]), `/admin/invoices/${o._id}/`, o.no, aed(o.totalFils)), st: o.status }))];
  return <><Top title={c.company || c.name} sub={`Customer since ${when(c.createdAt)}`}><a href={waLink(c.phone)} target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />WhatsApp</a><Link href={`/admin/quotes/new/?customer=${id}`} className="btn btn-soft">Create quotation</Link></Top>
    <div className="grid items-start gap-3 xl:grid-cols-[1.5fr_1fr]"><div className="flex min-w-0 flex-col gap-3"><Panel title="Everything that happened"><ActForm action={addNote.bind(null, id, null)} reset className="flex flex-wrap items-end gap-2.5 px-4.5 pb-4"><label className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1.5 text-sm font-medium">Add a note<input name="text" placeholder="Only staff can see this" className="input" /></label><button className="btn btn-tint min-h-12">Save note</button></ActForm><Timeline items={acts} /></Panel>{docs.length > 0 && <Panel title="Leads and documents"><ul>{docs.map((d) => <li key={d.k} className="flex items-center justify-between gap-3 border-t border-line px-4.5 py-2.5">{d.n}<Status s={d.st} /></li>)}</ul></Panel>}</div>
      <div className="flex min-w-0 flex-col gap-3"><Panel title="At a glance"><Pad><KV items={[["Phone", <a key="p" className="-my-1.5 inline-flex min-h-9 items-center font-medium underline" href={`tel:${c.phone}`}>{showPhone(c.phone)}</a>], ["Also uses", c.mergedPhones.map(showPhone).join(", ")], ["Owner", <Who key="w" name={c.ownerId ? who[c.ownerId] : null} />], ["Tags", <TagChips key="t" tags={c.tags} />], ["WhatsApp consent", <ConsentChip key="cc" consent={c.consent} />], ["Consent source", c.consent?.source], ["Consent set", c.consent?.at ? `${when(c.consent.at)}${c.consent.by ? ` by ${c.consent.by}` : ""}` : ""], ["Segment", [c.emirate, ...(c.tags ?? []), c.consent?.whatsapp ?? "unknown"].filter(Boolean).join(" · ")], ["Last contact", when(c.lastContactAt)]]} /></Pad></Panel>
        <Panel title="Deals"><Pad><KV items={[["Open deals", `${deals.open.n} · ${aed(deals.open.totalFils)} (${aed(deals.open.weightedFils)} weighted)`], ["Won", `${deals.won.n} · ${aed(deals.won.totalFils)}`], ["Lost", `${deals.lost.n} · ${aed(deals.lost.totalFils)}`]]} /></Pad></Panel>
        <Panel title="Tags, consent and extra fields"><Pad><ActForm action={saveCustomerCrm.bind(null, id)} className="grid gap-3.5">
          <Field name="tags" label="Tags" optional defaultValue={(c.tags ?? []).join(", ")} hint="Separated by commas, such as vip, amc-2027" />
          <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">WhatsApp broadcast consent</span><ModernSelect ariaLabel="WhatsApp broadcast consent" name="consent" defaultValue={c.consent?.whatsapp ?? "unknown"} className="block min-w-0" buttonClassName="w-full" options={[{ value: "unknown", label: "Not asked" }, { value: "opted-in", label: "Opted in" }, { value: "opted-out", label: "Opted out" }]} /></div>
          <Field name="consentSource" label="Consent source" optional defaultValue={c.consent?.source ?? ""} hint="Where they agreed, such as shop form or in person. Only saved when consent changes." />
          {(set.contactFields ?? []).map((d) => d.type === "select"
            ? <div key={d.key} className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">{cap(d.label)}</span><ModernSelect ariaLabel={d.label} name={`cf_${d.key}`} defaultValue={(c.customFields ?? {})[d.key] ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Not chosen" }, ...(d.options ?? []).map((o) => ({ value: o, label: cap(o) }))]} /></div>
            : <Field key={d.key} name={`cf_${d.key}`} label={d.label} optional type={d.type === "number" ? "number" : d.type === "date" ? "date" : "text"} step={d.type === "number" ? "any" : undefined} defaultValue={(c.customFields ?? {})[d.key] ?? ""} />)}
          <button className="btn btn-red justify-self-start">Save tags and consent</button>
        </ActForm></Pad></Panel>
        <Panel title="Details"><Pad><ActForm action={editCustomer.bind(null, id)} className="grid gap-3.5"><Field name="name" label="Name" defaultValue={c.name} required /><Field name="company" label="Company" optional defaultValue={c.company} /><Field name="trn" label="TRN" optional defaultValue={c.trn} hint="15 digits, printed on tax invoices" /><Field name="email" type="email" label="Email" optional defaultValue={c.email} /><div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Emirate <span className="font-normal text-mut">(optional)</span></span><ModernSelect ariaLabel="Emirate" name="emirate" defaultValue={c.emirate ?? ""} placeholder="Choose emirate" className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "No emirate" }, ...EMIRATES.map((e) => ({ value: e, label: cap(e) }))]} /></div><Field name="address" label="Address" optional defaultValue={c.address} /><button className="btn btn-red justify-self-start">Save</button></ActForm></Pad></Panel>
        {has(s.roles, ["hr"]) && <Panel title="Same person, two numbers?"><Pad><MergeCustomer action={mergeCustomer.bind(null, id)} keepLabel={c.company || c.name} keepPhone={showPhone(c.phone)} /><p className="mt-2 text-sm text-mut">All history moves here. This cannot be undone.</p></Pad></Panel>}</div></div></>;
}
