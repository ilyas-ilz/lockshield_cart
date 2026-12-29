import Link from "next/link";
import { SearchForm } from "@/components/admin/search-form";
import { StockSheet } from "@/components/admin/stock-sheet";
import { Panel, Top } from "@/components/admin/ui";
import { refillState } from "@/core/stock";
import { searchFilter } from "@/core/search-terms";
import { categories, products } from "@/server/repos/catalog";
import { readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Stock / refill sheet" };
const FILTERS = [["refill", "Needs refill (low + out)"], ["low", "Low stock"], ["out", "Out of stock"], ["tracked", "All tracked"], ["all", "All products"]] as const;
/** The refill sheet: low/out tracked products first, quantities editable in bulk. */
export default async function StockPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; cat?: string }> }) {
  await pageRole("catalogue");
  const p = await searchParams, q = (p.q ?? "").slice(0, 80), show = FILTERS.some(([k]) => k === p.show) ? p.show! : "refill", cat = Number(p.cat) || null;
  const [shop, cats] = await Promise.all([readSettings(), categories().find({ parentId: 0 }, { projection: { name: 1 } }).sort({ count: -1 }).limit(30).toArray()]);
  const lowExpr = { $expr: { $lte: ["$stockQty", { $ifNull: ["$lowStockAt", shop.defaultLowStockAt ?? 5] }] } };
  const where: Record<string, unknown> = { ...searchFilter(q),
    ...(show === "tracked" && { trackStock: true }),
    ...(show === "out" && { trackStock: true, stockQty: { $lte: 0 } }),
    ...(show === "low" && { trackStock: true, stockQty: { $gt: 0 }, ...lowExpr }),
    ...(show === "refill" && { trackStock: true, $or: [{ stockQty: { $lte: 0 } }, { stockQty: { $gt: 0 }, ...lowExpr }] }),
    ...(cat && { categoryIds: cat }) };
  const rows = await products().find(where as never, { projection: { name: 1, sku: 1, brand: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1 } }).sort({ stockQty: 1, name: 1 }).limit(500).toArray();
  const href = (o: Record<string, string | undefined>) => { const s = new URLSearchParams(); const all = { q: q || undefined, show: show !== "refill" ? show : undefined, cat: cat ? String(cat) : undefined, ...o }; for (const [k, v] of Object.entries(all)) if (v) s.set(k, v); return `/admin/products/stock/${s.size ? `?${s}` : ""}`; };
  return <><Top title="Stock / refill sheet" sub="Low and out-of-stock tracked products, ready to refill. Type new quantities and save once — orders reduce stock automatically.">
      <Link href="/admin/products/" className="btn btn-soft">All products</Link></Top>
    <div className="mb-2.5 flex flex-wrap items-center gap-2.5">
      <div className="w-full max-w-xl"><SearchForm action="/admin/products/stock/" q={q} label="Name, brand or part number" hidden={{ ...(show !== "refill" && { show }), ...(cat && { cat: String(cat) }) }} /></div>
      {FILTERS.map(([k, l]) => <Link key={k} href={href({ show: k !== "refill" ? k : undefined })} aria-current={show === k ? "page" : undefined} className={`inline-flex min-h-10 items-center rounded-full px-3.5 text-[.9375rem] font-medium ${show === k ? "bg-red text-white" : "bg-soft hover:bg-grey"}`}>{l}</Link>)}
    </div>
    <div className="mb-3 flex flex-wrap gap-1.5">{cats.map((c) => <Link key={c._id} href={href({ cat: cat === c._id ? undefined : String(c._id) })} className={`inline-flex min-h-9 items-center rounded-full px-3 text-sm ${cat === c._id ? "bg-ink text-white" : "bg-soft hover:bg-grey"}`}>{c.name}</Link>)}</div>
    <Panel><div className="p-3.5"><StockSheet rows={rows.map((r) => ({ id: r._id, name: r.name, sku: r.sku, brand: r.brand, qty: r.trackStock ? r.stockQty ?? 0 : null, lowAt: r.lowStockAt ?? shop.defaultLowStockAt ?? 5, state: refillState(r, { lowStockAt: shop.defaultLowStockAt }) }))} /></div></Panel>
    {rows.length === 500 && <p className="mt-2 text-sm text-mut">Showing the first 500. Search or pick a category to narrow it down.</p>}</>;
}
