import Link from "next/link";
import { has } from "@/core/access";
import { EMIRATES } from "@/core/crm";
import { CONSENT, type ConsentState } from "@/core/crm-plus";
import { pageHref, parsePaging } from "@/core/paging";
import { showPhone } from "@/core/whatsapp-link";
import { BulkCustomers, ImportCustomers } from "@/components/admin/crm-contacts";
import { ConsentChip, TagChips } from "@/components/admin/lead-bits";
import { SearchForm } from "@/components/admin/search-form";
import { Pad, Pager, Panel, Reach, RowLink, Table, Top, when, Who } from "@/components/admin/ui";
import { ModernSelect } from "@/components/admin/modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { getSettings } from "@/server/cached";
import { customerTags, listCustomers, type CustomerFilter } from "@/server/repos/crm";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Customers" };
type SP = { q?: string; tag?: string; emirate?: string; owner?: string; consent?: string; company?: string; page?: string; per?: string };
export default async function Customers({ searchParams }: { searchParams: Promise<SP> }) {
  const s = await pageRole("hr", "sales", "orders", "accounts"), p = await searchParams, { page, per } = parsePaging(p);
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
  const segment = [f.tag && `tag “${f.tag}”`, f.emirate, f.consent && `consent ${f.consent}`, f.company && `company like “${f.company}”`, f.owner === "none" ? "no owner" : f.owner ? `owner ${who[f.owner] ?? ""}` : ""].filter(Boolean).join(" · ");
  const sel = "flex min-w-36 flex-1 flex-col gap-1.5 text-[.9375rem] font-medium";
  const chips: { l: string; href: string }[] = [f.q && { l: `Search “${f.q}”`, href: h({ q: undefined }) }, f.tag && { l: `Tag: ${cap(f.tag)}`, href: h({ tag: undefined }) }, f.emirate && { l: cap(f.emirate), href: h({ emirate: undefined }) }, f.owner && { l: f.owner === "none" ? "No owner" : `Owner: ${cap(who[f.owner] ?? "")}`, href: h({ owner: undefined }) }, f.consent && { l: `Consent: ${f.consent === "opted-in" ? "Opted in" : f.consent === "opted-out" ? "Opted out" : "Not asked"}`, href: h({ consent: undefined }) }, f.company && { l: `Company: ${f.company}`, href: h({ company: undefined }) }].filter(Boolean) as { l: string; href: string }[];
  return <><Top title="Customers" sub={`${d.total.toLocaleString("en-US")} ${d.total === 1 ? "customer" : "customers"}. One record for each phone number.${segment ? ` Segment: ${segment}.` : ""}`}>
      <SearchForm action="/admin/customers/" q={f.q ?? ""} label="Name, company or phone" hidden={{ tag: f.tag, emirate: f.emirate, owner: f.owner, consent: f.consent, company: f.company, per: per !== 25 ? String(per) : undefined }} />
      <a href={exportHref} className="btn btn-soft">Export CSV</a>
    </Top>
    <Panel title="Find a segment"><Pad>
      <form action="/admin/customers/" method="get" className="flex flex-wrap items-end gap-2.5">
        {f.q && <input type="hidden" name="q" value={f.q} />}{per !== 25 && <input type="hidden" name="per" value={per} />}
        <div className={sel}><span>Tag</span><ModernSelect ariaLabel="Tag" name="tag" defaultValue={f.tag ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any tag" }, ...tags.map((t) => ({ value: t, label: cap(t) }))]} /></div>
        <div className={sel}><span>Emirate</span><ModernSelect ariaLabel="Emirate" name="emirate" defaultValue={f.emirate ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any emirate" }, ...EMIRATES.map((e) => ({ value: e, label: cap(e) }))]} /></div>
        {!s.own && <div className={sel}><span>Owner</span><ModernSelect ariaLabel="Owner" name="owner" defaultValue={f.owner ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any owner" }, { value: "none", label: "No owner" }, ...staff.map((x) => ({ value: x.id, label: cap(x.name) }))]} /></div>}
        <div className={sel}><span>WhatsApp consent</span><ModernSelect ariaLabel="WhatsApp consent" name="consent" defaultValue={f.consent ?? ""} className="block min-w-0" buttonClassName="w-full" options={[{ value: "", label: "Any consent" }, { value: "opted-in", label: "Opted in" }, { value: "opted-out", label: "Opted out" }, { value: "unknown", label: "Not asked" }]} /></div>
        <label className={sel}>Company contains<input name="company" defaultValue={f.company ?? ""} className="input min-h-11" placeholder="Trading" /></label>
        <button className="btn btn-tint min-h-11">Show</button>
        {segment && <Link href="/admin/customers/" className="btn btn-soft min-h-11">Clear</Link>}
      </form>
      {chips.length > 0 && <p className="mt-3.5 flex flex-wrap items-center gap-1.5" aria-label="Active filters"><span className="text-sm font-medium text-mut">Showing:</span>{chips.map((c) => <Link key={c.l} href={c.href} aria-label={`Remove filter ${c.l}`} className="press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-[.8125rem] font-semibold text-white hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2">{c.l}<span aria-hidden>×</span></Link>)}<Link href="/admin/customers/" className="press inline-flex min-h-9 items-center rounded-full px-2.5 text-[.8125rem] font-semibold underline underline-offset-3 hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2">Clear all</Link></p>}
    </Pad></Panel>
    <div className="mt-3"><Panel><BulkCustomers staff={staff.map((x) => ({ id: x.id, name: x.name + (x.off ? " (off)" : "") }))} canAssign={canAssign}>
      {canBulk && d.items.length > 1 && <p className="px-4.5 pt-3 text-sm text-mut"><label className="press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-soft px-3.5 font-semibold text-ink transition-colors hover:bg-[#e2e4e9] has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"><input type="checkbox" data-select-all className="check size-5 shrink-0" />Tick this page</label> to tag, {canAssign ? "assign or " : ""}opt out in bulk.</p>}
      <Table empty={segment || f.q ? "Nobody matches this segment" : "Customers appear here after their first order or message"}
        cols={[...(canBulk ? [{ h: "Select" }] : []), { h: "Customer" }, { h: "Phone", bare: true }, { h: "Tags", off: true }, { h: "Consent", off: true }, { h: "Emirate", bare: true }, { h: "Owner", off: true }, { h: "Orders", r: true, off: true }, { h: "Last contact", r: true, off: true }, { h: "Contact", r: true, side: true }]}
        rows={d.items.map((c) => ({ key: String(c._id), cells: [
          ...(canBulk ? [<input key="tick" type="checkbox" data-customer-id={String(c._id)} aria-label={`Tick ${c.company || c.name}`} className="check size-5 cursor-pointer" />] : []),
          <RowLink key="a" href={`/admin/customers/${c._id}/`} sub={c.company ? c.name : ""}>{c.company || c.name}</RowLink>,
          <span key="p" className="whitespace-nowrap tabular-nums" title={showPhone(c.phone)}>{showPhone(c.phone)}</span>, <TagChips key="t" tags={c.tags} />, <ConsentChip key="c" consent={c.consent} />, <span key="e" className="block max-w-32 truncate whitespace-nowrap" title={c.emirate || undefined}>{c.emirate ? cap(c.emirate) : "—"}</span>,
          <Who key="w" name={c.ownerId ? who[c.ownerId] : null} />, <span key="o" className="tabular-nums">{d.orders[String(c._id)] ?? 0}</span>, <span key="l" className="whitespace-nowrap tabular-nums" title={c.lastContactAt ? when(c.lastContactAt) : "No contact yet"}>{c.lastContactAt ? when(c.lastContactAt) : "—"}</span>,
          <span key="r" className="flex justify-end"><Reach phone={c.phone} name={c.name} staff={s.name} /></span>,
        ] }))} />
    </BulkCustomers></Panel></div>
    <Pager page={d.page} pages={d.pages} total={d.total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} />
    {canBulk && <div className="mt-3"><Panel title="Import customers from CSV"><Pad><ImportCustomers fieldKeys={(set.contactFields ?? []).map((x) => x.key)} /></Pad></Panel></div>}
  </>;
}
