import { has } from "@/core/access";
import { EMIRATES } from "@/core/crm";
import { CONSENT, type ConsentState } from "@/core/crm-plus";
import { one, pageHref, parsePaging } from "@/core/paging";
import { showPhone } from "@/core/whatsapp-link";
import { BulkCustomers, ImportCustomers } from "@/components/admin/crm-contacts";
import { ConsentChip, TagChips } from "@/components/admin/lead-bits";
import { SearchForm } from "@/components/admin/search-form";
import { Download } from "lucide-react";
import { Filters, Fold, Pad, Pager, Panel, Reach, RowLink, Table, Top, when, Who } from "@/components/admin/ui";
import { ModernSelect } from "@/components/admin/modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { getSettings } from "@/server/cached";
import { customerTags, listCustomers, type CustomerFilter } from "@/server/repos/crm";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Customers" };
export default async function Customers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole("hr", "sales", "orders", "accounts"), p = one(await searchParams), { page, per } = parsePaging(p);
  const f: CustomerFilter = {
    q: p.q?.trim() || undefined, tag: p.tag?.trim() || undefined,
    emirate: EMIRATES.find((e) => e === p.emirate), owner: s.own ? undefined : p.owner || undefined,
    consent: CONSENT.find((c) => c === p.consent) as ConsentState | undefined, company: p.company?.trim() || undefined,
  };
  const canBulk = has(s.roles, ["hr", "sales"]), canAssign = has(s.roles, ["hr"]);
  const [d, everyone, tags, set] = await Promise.all([listCustomers(f, s, page, per), listStaff(true), customerTags(s), getSettings()]);
  const who = Object.fromEntries(everyone.map((x) => [x.id, x.name])) as Record<string, string>, staff = s.own ? [] : everyone.filter((x) => x.active && x.roles.some((r) => r === "sales" || r === "hr" || r === "admin"));
  const keep: Record<string, string | undefined> = { q: f.q, tag: f.tag, emirate: f.emirate, owner: f.owner, consent: f.consent, company: f.company, per: per !== 25 ? String(per) : undefined };
  const h = (o: Record<string, string | undefined>) => pageHref("/admin/customers/", keep, o);
  const exportHref = pageHref("/admin/export/", { kind: "customers", q: f.q, tag: f.tag, emirate: f.emirate, owner: f.owner, consent: f.consent, company: f.company });
  const SAID: Record<string, string> = { "opted-in": "Said yes", "opted-out": "Said no", unknown: "Not asked" }, sel = "flex min-w-0 flex-col gap-1.5 text-[.9375rem] font-medium";
  const chips = [f.q && { l: `Search “${f.q}”`, href: h({ q: undefined }) }, f.tag && { l: `Tag: ${cap(f.tag)}`, href: h({ tag: undefined }) }, f.emirate && { l: cap(f.emirate), href: h({ emirate: undefined }) }, f.owner && { l: f.owner === "none" ? "No owner" : `Owner: ${cap(who[f.owner] ?? "")}`, href: h({ owner: undefined }) }, f.consent && { l: `WhatsApp offers: ${SAID[f.consent]}`, href: h({ consent: undefined }) }, f.company && { l: `Company: ${f.company}`, href: h({ company: undefined }) }], on = chips.filter(Boolean).length - (f.q ? 1 : 0);
  return <><Top title={s.own ? "Your customers" : "Customers"} sub={`${d.total.toLocaleString("en-US")} ${d.total === 1 ? "customer" : "customers"}. Each phone number is kept once.`}><SearchForm action="/admin/customers/" q={f.q ?? ""} label="Name, company or phone" hidden={{ tag: f.tag, emirate: f.emirate, owner: f.owner, consent: f.consent, company: f.company, per: per !== 25 ? String(per) : undefined }} /><a href={exportHref} className="btn btn-soft"><Download size={18} aria-hidden />Excel list</a></Top>
    <Filters clear="/admin/customers/" items={chips} />
    <div className="flex flex-col gap-3"><Fold title="Filter the list" now={on ? `${on} ${on === 1 ? "filter" : "filters"} on` : "By tag, emirate, owner, WhatsApp offers or company"}><Pad className="!pt-3">
      <form action="/admin/customers/" method="get" className="grid grid-cols-2 items-end gap-3 lg:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {f.q && <input type="hidden" name="q" value={f.q} />}{per !== 25 && <input type="hidden" name="per" value={per} />}
        <div className={sel}><span>Tag</span><ModernSelect ariaLabel="Tag" name="tag" defaultValue={f.tag ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any tag" }, ...tags.map((t) => ({ value: t, label: cap(t) }))]} /></div>
        <div className={sel}><span>Emirate</span><ModernSelect ariaLabel="Emirate" name="emirate" defaultValue={f.emirate ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any emirate" }, ...EMIRATES.map((e) => ({ value: e, label: cap(e) }))]} /></div>
        {!s.own && <div className={sel}><span>Owner</span><ModernSelect ariaLabel="Owner" name="owner" defaultValue={f.owner ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any owner" }, { value: "none", label: "No owner" }, ...staff.map((x) => ({ value: x.id, label: cap(x.name) }))]} /></div>}
        <div className={sel}><span>WhatsApp offers</span><ModernSelect ariaLabel="WhatsApp offers" name="consent" defaultValue={f.consent ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any answer" }, ...Object.entries(SAID).map(([value, label]) => ({ value, label }))]} /></div>
        <label className={sel}>Company contains<input name="company" defaultValue={f.company ?? ""} className="input" placeholder="Trading" /></label>
        <button className="btn btn-tint">Show</button>
      </form></Pad></Fold>
    <Panel><BulkCustomers staff={staff.map((x) => ({ id: x.id, name: x.name + (x.off ? " (off)" : "") }))} canAssign={canAssign}>
      {canBulk && d.items.length > 1 && <label className="flex min-h-12 cursor-pointer items-center gap-3 px-4 font-medium"><input type="checkbox" data-select-all className="check size-5 shrink-0" />Tick everyone on this page<span className="font-normal text-mut max-sm:hidden">to change them together</span></label>}
      <Table empty={on || f.q ? "Nobody matches. Clear a filter to see more." : "Customers appear here after their first order or message"}
        cols={[...(canBulk ? [{ h: "" }] : []), { h: "Customer", bare: true }, { h: "Phone", bare: true }, { h: "Tags", off: true }, { h: "WhatsApp offers", off: true }, { h: "Emirate", bare: true }, { h: "Owner", off: true }, { h: "Orders", r: true, off: true }, { h: "Last contact", off: true }, { h: "", r: true, side: true }]}
        rows={d.items.map((c) => ({ key: String(c._id), cells: [
          ...(canBulk ? [<input key="tick" type="checkbox" data-customer-id={String(c._id)} aria-label={`Tick ${c.company || c.name}`} className="check size-5 cursor-pointer" />] : []),
          <RowLink key="a" href={`/admin/customers/${c._id}/`} sub={c.company ? c.name : ""}>{c.company || c.name}</RowLink>,
          <span key="p" className="whitespace-nowrap tabular-nums">{showPhone(c.phone)}</span>, <TagChips key="t" tags={c.tags} />, <ConsentChip key="c" consent={c.consent} />, c.emirate ? cap(c.emirate) : "",
          <Who key="w" name={c.ownerId ? who[c.ownerId] : null} />, <span key="o" className="tabular-nums">{d.orders[String(c._id)] ?? 0}</span>, <span key="l" className="whitespace-nowrap">{c.lastContactAt ? when(c.lastContactAt) : "Not yet"}</span>,
          <span key="r" className="wrap-r flex"><Reach phone={c.phone} name={c.name} staff={s.name} /></span>,
        ] }))} />
    </BulkCustomers></Panel>
    <div className="-mt-2.5"><Pager page={d.page} pages={d.pages} total={d.total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></div>
    {canBulk && <Fold title="Add many customers from a file" now="A CSV file from Excel or your phone"><Pad className="!pt-3"><ImportCustomers fieldKeys={(set.contactFields ?? []).map((x) => x.key)} /></Pad></Fold>}</div>
  </>;
}
