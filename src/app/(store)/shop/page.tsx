import type { Metadata } from "next";
import Link from "@/components/link";
import { SlidersHorizontal } from "lucide-react";
import { Filters } from "@/components/store/filters";
import { EnquiryForm } from "@/components/store/enquiry-form";
import { GoLink, Listing, Pagination, PendingArea, Toolbar } from "@/components/store/listing";
import { parseAvailability, parseBrands } from "@/core/list-filters";
import { Grid } from "@/components/store/product-card";
import { shortGroup } from "@/core/shelf";
import { toFils } from "@/core/money";
import { env } from "@/env";
import { allBrands, facetsCached, getCategory, getTree, listCached, realBrands } from "@/server/cached";
import { col } from "@/server/db";
import { calm } from "@/server/rate-limit";
import { pageMeta } from "@/server/seo";
type SP = Record<string, string | string[] | undefined>; type P = { searchParams: Promise<SP> };
const one = (s: SP, k: string) => { const v = s[k]; return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""; };
const SORTS = ["popular", "low", "high", "name"] as const;
function read(s: SP) { const sort = SORTS.find((x) => x === one(s, "sort")) ?? "popular", n = Number(one(s, "page")), brands = parseBrands([s.brand, s.brands]), availability = parseAvailability(one(s, "avail"), one(s, "stock")); return { q: one(s, "q").slice(0, 80), category: one(s, "category").slice(0, 200), brand: brands[0] ?? "", brands, min: one(s, "min").slice(0, 12), max: one(s, "max").slice(0, 12), stock: availability === "in", availability, sort, page: Number.isInteger(n) && n > 0 && n < 10000 ? n : 1 }; }
export async function generateMetadata({ searchParams }: P): Promise<Metadata> {
  const f = read(await searchParams), plain = !f.q && !f.category && !f.brands.length && !f.min && !f.max && !f.availability && f.sort === "popular";
  return pageMeta({ title: f.q ? `Search: ${f.q} | Lock Shield Cart` : `Shop fire safety products${f.page > 1 ? `, page ${f.page}` : ""} | Lock Shield Cart`, description: "Search fire alarm, extinguisher, emergency light and fire-fighting products with prices in AED. Free delivery over AED 1,000 across the UAE.", path: plain && f.page > 1 ? `/shop/?page=${f.page}` : "/shop/", index: plain });
}
export default async function Shop({ searchParams }: P) {
  const f = read(await searchParams), [cat, tree, brands] = await Promise.all([f.category ? getCategory(f.category) : null, getTree(), allBrands()]);
  const filter = { q: f.q.toLowerCase() || undefined, categoryId: cat?._id, brandSlugs: await realBrands(f.brands), minFils: f.min ? toFils(f.min) ?? undefined : undefined, maxFils: f.max ? toFils(f.max) ?? undefined : undefined, availability: f.availability || undefined };
  const [data, facets] = await Promise.all([listCached({ ...filter, sort: f.sort, page: f.page }), facetsCached(filter)]);
  /* Only the search itself is counted. With a filter on top, "nothing found" would say something about the filter. */
  if (f.q.length > 1 && f.page === 1 && !f.category && !f.brands.length && !f.min && !f.max && !f.availability && f.sort === "popular" && (await calm("search"))) await col<{ _id: string; n: number; found: boolean; at: Date }>("searches").updateOne({ _id: f.q.toLowerCase() }, { $inc: { n: 1 }, $set: { found: data.total > 0, at: new Date() } }, { upsert: true }).catch(() => {});
  const query = new URLSearchParams(Object.entries({ q: f.q, category: f.category, min: f.min, max: f.max, avail: f.availability, sort: f.sort === "popular" ? "" : f.sort }).filter(([, v]) => v));
  f.brands.forEach((b) => query.append("brand", b));
  const used = [f.category, f.brands.length, f.min || f.max, f.availability].filter(Boolean).length;
  const without = (...k: string[]) => { const q = new URLSearchParams(query); k.forEach((x) => q.delete(x)); return `/shop/${q.size ? "?" + q : ""}`; };
  const chips = [f.q && { l: `“${f.q}”`, h: without("q") }, cat && { l: cat.name, h: without("category") }, f.brands.length && { l: f.brands.map((b) => brands.find((x) => x.slug === b)?.name ?? b).join(", "), h: without("brand") }, (f.min || f.max) && { l: `AED ${f.min || "0"} to ${f.max || "any"}`, h: without("min", "max") }, f.availability && { l: f.availability === "in" ? "In Stock" : "Available on Request", h: without("avail", "stock") }].filter(Boolean) as { l: string; h: string }[];
  const to = (path: string) => { const q = new URLSearchParams(query); if (path) q.set("category", path); else q.delete("category"); return `/shop/${q.size ? "?" + q : ""}`; }, tops = tree.filter((c) => c.count >= 5 && c.path !== "services"), flat = tops.flatMap((c) => [{ path: c.path, name: c.name, n: c.count, sub: false }, ...c.children.filter((k) => k.count).map((k) => ({ path: k.path, name: shortGroup(k.name), n: k.count, sub: true }))]);
  const links = [{ path: "", name: "All categories", n: 0, href: to(""), on: !f.category }, ...flat.filter((c) => !c.sub || (f.category && c.path.startsWith(f.category.split("/")[0]! + "/"))).map((c) => ({ ...c, href: to(c.path), on: c.path === f.category }))];
  const total = <>{data.total.toLocaleString("en-US")} {data.total === 1 ? "product" : "products"}</>;
  return <main className="wrap pt-3 lg:pt-3.5"><Listing><div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2"><div className="flex flex-wrap items-baseline gap-x-4"><h1 className="h-page">{f.q ? <>Results for “{f.q}”</> : cat ? cat.name : "Fire safety products"}</h1><p role="status" className="lg:text-lg">{total}</p></div><div className="flex gap-2.5 max-sm:w-full"><details className="group min-w-0 flex-1 lg:hidden"><summary className="btn btn-tint w-full !min-h-11"><SlidersHorizontal size={18} aria-hidden />Filter{used > 0 && <span className="rounded-full bg-red px-2 text-xs leading-5 text-white">{used}</span>}</summary><div className="absolute inset-x-4 z-20 mt-2 shadow-[0_24px_60px_-18px_rgb(15_16_19/.4)]"><Filters key={query.toString()} f={f} brands={brands} categories={flat} facets={facets} /></div></details></div></div>
    {chips.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{chips.map((c) => <GoLink key={c.l} href={c.h} className="chip-x inline-flex min-h-11 items-center gap-2 rounded-full bg-redt px-4 font-medium text-deep" aria-label={`Remove ${c.l}`}>{c.l}<span aria-hidden>×</span></GoLink>)}</div>}
    <div className="mt-3 grid gap-7 lg:mt-3.5 lg:grid-cols-[16rem_1fr] lg:items-start"><aside aria-label="Filters" className="no-bar max-lg:hidden lg:sticky lg:top-[3.75rem] lg:max-h-[calc(100dvh-4.5rem)] lg:overflow-y-auto lg:px-0.5 lg:py-0.5"><Filters key={query.toString()} f={f} brands={brands} categories={flat} links={links} facets={facets} /></aside>
      <div className="min-w-0"><Toolbar from={data.total ? (f.page - 1) * 24 + 1 : 0} to={(f.page - 1) * 24 + data.items.length} total={data.total} sort={f.sort} /><PendingArea>{data.items.length ? <><Grid items={data.items} /><Pagination page={f.page} pages={data.pages} base="/shop/" query={query.toString()} /></> :  <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]"><div><h2 className="h-title">{data.total ? "This page is empty" : "Nothing matches yet"}</h2><p className="mt-2 max-w-[50ch]">We can often source parts that are not listed. Tell us the part number and we will find a price.</p><Link href="/shop/" className="btn btn-soft mt-4">See all products</Link></div><EnquiryForm kind="quote" siteKey={env.TURNSTILE_SITE_KEY} /></div>}</PendingArea></div></div></Listing></main>;
}
