import { Download } from "lucide-react";
import { SearchForm } from "@/components/admin/search-form";
import { Bar, Pager, Panel, RowLink, Status, Table, Tabs, Top, when, Who } from "@/components/admin/ui";
import { ORDER_STATUS } from "@/core/crm";
import { aed } from "@/core/money";
import { clampPage, one, pageHref, parsePaging } from "@/core/paging";
import { like, names } from "@/server/repos/crm";
import { orders } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Orders" };
export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("orders", "accounts"); const p = one(await searchParams), st = ORDER_STATUS.find((x) => x === p.status), q = p.q?.trim() ?? "", { page: asked, per } = parsePaging(p), find = q ? { $or: [{ no: like(q) }, { "contact.name": like(q) }, { "contact.company": like(q) }, { "contact.phone": like(q.replace(/^0/, "")) }] } : {}, w = { ...find, ...(st && { status: st }) } as any;
  const [total, counts, who] = await Promise.all([orders().countDocuments(w), orders().aggregate<{ _id: string; n: number }>([{ $match: find }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray(), names()]), kept = clampPage(asked, total, per), items = await orders().find(w).sort({ createdAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(), h = (o: Record<string, string | undefined>) => pageHref("/admin/orders/", { status: st, q: q || undefined, per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Orders" sub={`${total.toLocaleString("en-US")} ${total === 1 ? "order" : "orders"}${st ? `, ${st.toLowerCase()}` : ""}`} /><Bar tabs={<Tabs label="Status" items={[{ l: "All", href: h({ status: undefined }), on: !st }, ...ORDER_STATUS.map((x) => ({ l: x, href: h({ status: x }), on: st === x, n: counts.find((c) => c._id === x)?.n ?? 0 }))]} />}><SearchForm action="/admin/orders/" q={q} label="Number, name or phone" hidden={{ status: st, per: per !== 25 ? String(per) : undefined }} /><a href={`/admin/export/?kind=orders${st ? `&status=${st}` : ""}`} className="btn btn-soft"><Download size={18} aria-hidden />Excel list</a></Bar>
    <Panel><Table empty={q ? `No order matches “${q}”` : st ? `No orders are ${st.toLowerCase()} now` : "No orders yet. An order from the website or an accepted quotation appears here."} cols={[{ h: "Order" }, { h: "Status", side: true }, { h: "Total", bare: true }, { h: "Emirate", bare: true }, { h: "Handled by", off: true }, { h: "Placed", r: true, bare: true }]} rows={items.map((o) => ({ key: String(o._id), cells: [<RowLink key="a" href={`/admin/orders/${o._id}/`} sub={o.contact.company || o.contact.name}>{o.no}</RowLink>, <Status key="s" s={o.status} />, o.totals.needsQuote ? "Price needed" : aed(o.totals.totalFils), o.contact.emirate, <Who key="w" name={o.handlerId ? who[o.handlerId] : null} />, when(o.createdAt)] }))} /></Panel><Pager page={kept.page} pages={kept.pages} total={total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></>;
}
