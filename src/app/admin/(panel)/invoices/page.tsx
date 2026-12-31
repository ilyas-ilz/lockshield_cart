import Link from "@/components/link";
import { Download, Plus } from "lucide-react";
import { SearchForm } from "@/components/admin/search-form";
import { Bar, date, Pager, Panel, RowLink, Status, Table, Tabs, Top } from "@/components/admin/ui";
import { paidFils, payState } from "@/core/invoice";
import { aed } from "@/core/money";
import { one, pageHref, parsePaging } from "@/core/paging";
import { invoiceTabs, listInvoices, ordersToInvoice } from "@/server/repos/reports";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Invoices" };
export default async function Invoices({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("accounts"); const p = one(await searchParams), show = invoiceTabs.find((x) => x === p.show) ?? "All", q = p.q?.trim() ?? "", { page: asked, per } = parsePaging(p), d = await listInvoices(show, q, asked, per), page = d.page;
  const ready = show === "All" && !q && page === 1 ? await ordersToInvoice() : null, h = (o: Record<string, string | undefined>) => pageHref("/admin/invoices/", { show: show !== "All" ? show : undefined, q: q || undefined, per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Invoices" sub={`${aed(d.open)} is unpaid. ${aed(d.late)} of it is overdue.`}><Link href="/admin/invoices/new/" className="btn btn-red"><Plus size={18} aria-hidden />New invoice</Link></Top>
    {ready && ready.length > 0 && <Panel title="Orders without an invoice" className="mb-3"><Table empty="" cols={[{ h: "Order" }, { h: "Status", side: true }, { h: "Total", bare: true }, { h: "Placed", r: true, bare: true }]} rows={ready.map((o) => ({ key: String(o._id), cells: [<RowLink key="a" href={`/admin/orders/${o._id}/`} sub={o.contact.company || o.contact.name}>{o.no}</RowLink>, <Status key="s" s={o.status} />, aed(o.totals.totalFils), date(o.createdAt)] }))} /></Panel>}
    <Bar tabs={<Tabs label="Show" items={invoiceTabs.map((x) => ({ l: x, href: h({ show: x === "All" ? undefined : x }), on: show === x }))} />}><SearchForm action="/admin/invoices/" q={q} label="Number or customer" hidden={{ show: show !== "All" ? show : undefined, per: per !== 25 ? String(per) : undefined }} /><a href="/admin/export/?kind=invoices" className="btn btn-soft"><Download size={18} aria-hidden />Excel list</a></Bar>
    <Panel><Table empty="No invoices here. Open an order and press “Prepare invoice”." cols={[{ h: "Invoice" }, { h: "Status", side: true }, { h: "Total", bare: true }, { h: "Still open", off: true }, { h: "Date", off: true }, { h: "Due", r: true }]} rows={d.items.map((v) => ({ key: String(v._id), cells: [<RowLink key="a" href={`/admin/invoices/${v._id}/`} sub={v.buyer.name}>{v.creditOf ? "Credit note " : ""}{v.officialNo ?? v.no}</RowLink>, <Status key="s" s={payState(v)} />, aed(v.totalFils), v.status === "Issued" && !v.creditOf ? aed(v.totalFils - paidFils(v.payments)) : "", date(v.invoiceDate), v.creditOf ? "" : date(v.dueAt)] }))} /></Panel><Pager page={page} pages={d.pages} total={d.total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} />
    {ready && !ready.length && <p className="mt-3 text-mut">Every confirmed order has its invoice.</p>}</>;
}
