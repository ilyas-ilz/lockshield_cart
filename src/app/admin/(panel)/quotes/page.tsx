import Link from "@/components/link";
import { Plus } from "lucide-react";
import { SearchForm } from "@/components/admin/search-form";
import { Bar, date, Pager, Panel, RowLink, Status, Table, Tabs, Top, Who } from "@/components/admin/ui";
import { aed } from "@/core/money";
import { clampPage, one, pageHref, parsePaging } from "@/core/paging";
import { like, mine, names } from "@/server/repos/crm";
import { quotes } from "@/server/repos/quotes";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Quotations" };
export default async function Quotes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole("hr", "sales", "orders"), p = one(await searchParams), ST = ["Draft", "Sent", "Accepted", "Declined"] as const, st = ST.find((x) => x === p.status), q = p.q?.trim() ?? "", { page: asked, per } = parsePaging(p), w = { ...mine(s), ...(q && { $or: [{ no: like(q) }, { "contact.name": like(q) }, { "contact.company": like(q) }] }), ...(st && { status: st }) } as any, [total, who, open] = await Promise.all([quotes().countDocuments(w), names(), quotes().aggregate<{ s: number }>([{ $match: { ...mine(s), status: "Sent" } }, { $group: { _id: null, s: { $sum: "$totals.totalFils" } } }]).toArray()]), kept = clampPage(asked, total, per), l = await quotes().find(w).sort({ createdAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(), h = (o: Record<string, string | undefined>) => pageHref("/admin/quotes/", { status: st, q: q || undefined, per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Quotations" sub={`${aed(open[0]?.s ?? 0)} is with customers now.`}><Link href="/admin/quotes/new/" className="btn btn-red"><Plus size={18} aria-hidden />New quotation</Link></Top><Bar tabs={<Tabs label="Status" items={[{ l: "All", href: h({ status: undefined }), on: !st }, ...ST.map((x) => ({ l: x, href: h({ status: x }), on: st === x }))]} />}><SearchForm action="/admin/quotes/" q={q} label="Number or name" hidden={{ status: st, per: per !== 25 ? String(per) : undefined }} /></Bar>
    <Panel><Table empty={q ? `No quotation matches “${q}”` : "No quotations here"} cols={[{ h: "Quotation" }, { h: "Status", side: true }, { h: "Total", bare: true }, { h: "Prepared by", off: true }, { h: "Valid until" }, { h: "Made", r: true, off: true }]} rows={l.map((o) => ({ key: String(o._id), cells: [<RowLink key="a" href={`/admin/quotes/${o._id}/`} sub={o.contact.company || o.contact.name}>{o.no}</RowLink>, <Status key="s" s={o.status} />, aed(o.totals.totalFils), <Who key="w" name={who[o.ownerId]} />, <span key="v" className={o.status === "Sent" && o.validUntil < new Date() ? "font-medium text-bad" : ""}>{date(o.validUntil)}</span>, date(o.createdAt)] }))} /></Panel><Pager page={kept.page} pages={kept.pages} total={total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></>;
}
