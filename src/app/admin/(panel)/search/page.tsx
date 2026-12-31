import { Empty, Panel, RowLink, Status, Top } from "@/components/admin/ui";
import { has } from "@/core/access";
import { aed } from "@/core/money";
import { one } from "@/core/paging";
import { showPhone } from "@/core/whatsapp-link";
import { col } from "@/server/db";
import { like, listCustomers, mine } from "@/server/repos/crm";
import { listProducts } from "@/server/repos/catalog";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Search" };
export default async function AdminSearch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole(), q = (one(await searchParams).q ?? "").trim().slice(0, 60), can = (...r: Parameters<typeof has>[1][number][]) => q.length > 1 && has(s.roles, r), by = { $or: [{ no: like(q) }, { "contact.name": like(q) }, { "contact.company": like(q) }, { "buyer.name": like(q) }] } as any, get = (n: string, w = {}) => col<any>(n).find({ ...by, ...w }).sort({ createdAt: -1 }).limit(10).toArray();
  const [cu, or, qu, inv, pr] = await Promise.all([can("hr", "sales", "orders", "accounts") ? listCustomers(q, s, 1).then((x) => x.items.slice(0, 10)) : [], can("orders", "accounts") ? get("orders") : [], can("hr", "sales", "orders") ? get("quotes", mine(s)) : [], can("accounts") ? get("invoices") : [], can("catalogue") ? listProducts({ q, page: 1 }).then((x) => x.items.slice(0, 10)) : []]);
  const B = ({ t, rows }: { t: string; rows: { k: string; href: string; a: string; b: string; s?: string }[] }) => rows.length ? <Panel title={t}><ul>{rows.map((r) => <li key={r.k} className="flex items-center justify-between gap-3 relative border-t border-line px-4 py-2.5 hover:bg-[#f5f7f8]"><RowLink href={r.href} sub={r.b}>{r.a}</RowLink>{r.s && <Status s={r.s} />}</li>)}</ul></Panel> : null, none = !cu.length && !or.length && !qu.length && !inv.length && !pr.length;
  return <><Top title={q ? `Found for “${q}”` : "Search"} />{none ? <Panel className="pt-3"><Empty>{q ? "Nothing found. Try a phone number, a company name or an order number." : "Type a name, a phone number or an order number in the box at the top."}</Empty></Panel> : <div className="grid items-start gap-3 xl:grid-cols-2"><B t="Customers" rows={cu.map((c) => ({ k: String(c._id), href: `/admin/customers/${c._id}/`, a: c.company || c.name, b: showPhone(c.phone) }))} /><B t="Orders" rows={or.map((o) => ({ k: String(o._id), href: `/admin/orders/${o._id}/`, a: o.no, b: `${o.contact.company || o.contact.name}, ${aed(o.totals.totalFils)}`, s: o.status }))} /><B t="Quotations" rows={qu.map((o) => ({ k: String(o._id), href: `/admin/quotes/${o._id}/`, a: o.no, b: `${o.contact.company || o.contact.name}, ${aed(o.totals.totalFils)}`, s: o.status }))} /><B t="Invoices" rows={inv.map((o) => ({ k: String(o._id), href: `/admin/invoices/${o._id}/`, a: o.no, b: `${o.buyer.name}, ${aed(o.totalFils)}`, s: o.status }))} /><B t="Products" rows={pr.map((o) => ({ k: String(o._id), href: `/admin/products/${o._id}/`, a: o.name, b: o.priceFils === null ? "No price" : aed(o.priceFils) }))} /></div>}</>;
}
