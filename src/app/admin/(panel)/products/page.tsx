import Link from "@/components/link";
import { Download } from "lucide-react";
import { GoSelect } from "@/components/admin/go-select";
import { SearchForm } from "@/components/admin/search-form";
import { Bar, Chip, Filters, Pager, Panel, RowLink, Table, Tabs, Top } from "@/components/admin/ui";
import { imageUrl } from "@/core/media-url";
import { aed } from "@/core/money";
import { one, pageHref, parsePaging } from "@/core/paging";
import { categories } from "@/server/repos/catalog";
import { adminProducts, NEEDS, type Need } from "@/server/repos/products-admin";
import { pageRole } from "@/server/staff";
import { refillState } from "@/core/stock";
export const metadata = { title: "Products" };
/* The four lists used every day are buttons. The gaps in the product data are one choice beside them. */
const MAIN: Need[] = ["all", "low", "out", "hidden"], GAPS: Need[] = ["price", "photo", "sku", "brand", "specs", "text", "untracked", "tracked"];
const WHY: Partial<Record<Need, string>> = {
  price: "The shop shows “Ask for price” for these. Open a product to set its price, or change many at once with “Prices from a file”.", photo: "Customers see an empty box. Open a product and add a photo.", sku: "Price files find a product by its part number. Open a product to fill it in.",
  brand: "Open a product and choose its brand. A brand guessed from the name counts as missing until you save the product.", specs: "Write at least three lines such as “Weight: 6 kg” in the full description. They become the table on the product page.", text: "Open a product and write a description.", untracked: "The number in stock is not known, so orders do not count it down. Switch counting on in the product.",
};
export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("catalogue"); const p = one(await searchParams), q = (p.q ?? "").slice(0, 80), need = (p.need && p.need in NEEDS ? p.need : "all") as Need, cat = Number(p.cat) || null, { page, per } = parsePaging(p), r = await adminProducts({ q, need, category: cat, page, per }), name = cat ? (await categories().findOne({ _id: cat }))?.name : null;
  const h = (o: Record<string, string | undefined>) => pageHref("/admin/products/", { q: q || undefined, need: need !== "all" ? need : undefined, cat: cat ? String(cat) : undefined, per: per !== 25 ? String(per) : undefined }, o), n = (k: Need) => r.counts[k].toLocaleString("en-US");
  return <><Top title="Products" sub={`${r.total.toLocaleString("en-US")} ${r.total === 1 ? "product" : "products"}${need !== "all" ? `, ${NEEDS[need].toLowerCase()}` : ""}`}><a href="/admin/export/?kind=products" className="btn btn-soft"><Download size={18} aria-hidden />Excel list</a><Link href="/admin/products/new/" className="btn btn-red">Add product</Link></Top>
    <Bar tabs={<Tabs label="Show" items={MAIN.map((k) => ({ l: NEEDS[k], n: r.counts[k], href: h({ need: k !== "all" ? k : undefined }), on: need === k }))} />}><GoSelect className="lg:!w-56" label="Products that miss something" value={GAPS.includes(need) ? need : ""} options={[{ v: "", l: "Something missing", href: h({ need: undefined }) }, ...GAPS.map((k) => ({ v: k, l: `${NEEDS[k]}, ${n(k)}`, href: h({ need: k }) }))]} /><SearchForm action="/admin/products/" q={q} label="Name, brand or part number" hidden={{ need: need !== "all" ? need : undefined, cat: cat ? String(cat) : undefined, per: per !== 25 ? String(per) : undefined }} /></Bar>
    <Filters clear="/admin/products/" items={[q && { l: `Search “${q}”`, href: h({ q: undefined }) }, !!cat && { l: `Category: ${name ?? "removed"}`, href: h({ cat: undefined }) }, GAPS.includes(need) && { l: NEEDS[need], href: h({ need: undefined }) }]} />
    {WHY[need] && <p className="mb-3 max-w-[80ch] text-mut">{WHY[need]}</p>}
    <Panel><Table empty="No product matches" cols={[{ h: "Product" }, { h: "Part number", off: true }, { h: "Brand", off: true }, { h: "In stock", r: true }, { h: "Price", r: true, side: true }, { h: "On the website", bare: true }]} rows={r.items.map((x) => { const st = refillState(x); return { key: String(x._id), cells: [
      <div key="n" className="flex items-center gap-3">{x.images[0] ? <img src={imageUrl(x.images[0].key, 320)} alt="" loading="lazy" className="size-11 shrink-0 rounded-lg bg-soft object-contain p-0.5 mix-blend-multiply" /> : <span className="size-11 shrink-0 rounded-lg bg-soft" />}<RowLink href={`/admin/products/${x._id}/`}>{x.name}</RowLink></div>,
      <span key="sku" className="block max-w-44 truncate whitespace-nowrap tabular-nums" title={x.sku?.trim()}>{x.sku?.trim() || <span className="text-mut">None</span>}</span>, <span key="br" className="block max-w-40 truncate whitespace-nowrap" title={x.brand?.trim()}>{x.brand?.trim() || <span className="text-mut">None</span>}</span>,
      <span key="st" className="wrap-r inline-flex items-center gap-2 tabular-nums">{st === "low" ? <Chip t={`${x.stockQty} left`} k="a" /> : st === "out" ? <Chip t="0" k="r" /> : x.trackStock ? x.stockQty ?? 0 : <span className="text-mut">{x.inStock ? "Yes" : "No"}</span>}</span>,
      x.priceFils === null ? <span key="p" className="whitespace-nowrap text-mut">Ask for price</span> : <span key="p" className="font-medium whitespace-nowrap tabular-nums">{aed(x.priceFils)}</span>, x.hidden ? <Chip key="s" t="Hidden" /> : !x.inStock ? <Chip key="s" t="On request" k="a" /> : <Chip key="s" t="For sale" k="g" />] }; })} /></Panel>
    <Pager page={r.page} pages={r.pages} total={r.total} per={per} href={(k) => h({ page: k > 1 ? String(k) : undefined })} perHref={(k) => h({ per: k !== 25 ? String(k) : undefined, page: undefined })} /></>;
}
