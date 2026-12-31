import { Download } from "lucide-react";
import { GoSelect } from "@/components/admin/go-select";
import { SearchForm } from "@/components/admin/search-form";
import { StockSheet } from "@/components/admin/stock-sheet";
import { Bar, Tabs, Top } from "@/components/admin/ui";
import { one } from "@/core/paging";
import { refillState } from "@/core/stock";
import { searchFilter } from "@/core/search-terms";
import { categories, products } from "@/server/repos/catalog";
import { readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Stock" };
const FILTERS = [["refill", "To refill"], ["low", "Low stock"], ["out", "Out of stock"], ["tracked", "All counted"], ["all", "All products"]] as const;
/** The refill sheet: low/out tracked products first, quantities editable in bulk. */
export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("catalogue");
  const p = one(await searchParams), q = (p.q ?? "").slice(0, 80), show = FILTERS.some(([k]) => k === p.show) ? p.show! : "refill", cat = Number(p.cat) || null;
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
  return <><Top title="Stock" sub="Type the new number beside a product and press Save. Website orders count the stock down by themselves."><a href="/admin/export/?kind=refill" className="btn btn-soft"><Download size={18} aria-hidden />Excel list to refill</a></Top>
    <Bar tabs={<Tabs label="Show" items={FILTERS.map(([k, l]) => ({ l, href: href({ show: k !== "refill" ? k : undefined }), on: show === k }))} />}><GoSelect className="lg:!w-52" label="Category" value={cat ? String(cat) : ""} options={[{ v: "", l: "All categories", href: href({ cat: undefined }) }, ...cats.map((c) => ({ v: String(c._id), l: c.name, href: href({ cat: String(c._id) }) }))]} /><SearchForm action="/admin/products/stock/" q={q} label="Name, brand or part number" hidden={{ show: show !== "refill" ? show : undefined, cat: cat ? String(cat) : undefined }} /></Bar>
    <StockSheet rows={rows.map((r) => ({ id: r._id, name: r.name, sku: r.sku, brand: r.brand, qty: r.trackStock ? r.stockQty ?? 0 : null, lowAt: r.lowStockAt ?? shop.defaultLowStockAt ?? 5, state: refillState(r, { lowStockAt: shop.defaultLowStockAt }) }))} empty={q || cat ? "No product matches." : show === "refill" || show === "low" || show === "out" ? "Nothing here now. A product appears when its number gets low. Counting is switched on in the product itself." : "No product is counted yet. Open a product and switch on “Count the stock”."} />
    {rows.length === 500 && <p className="mt-2 text-sm text-mut">These are the first 500. Search or choose a category to see the others.</p>}</>;
}
