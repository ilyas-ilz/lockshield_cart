import Link from "@/components/link";
import { ShieldCheck, SlidersHorizontal } from "lucide-react";
import type { Facets } from "@/core/list-filters";
import { shortGroup } from "@/core/shelf";
import { allBrands, getTree } from "@/server/cached";
import type { Faq, ProductCard } from "@/server/types";
import { Crumbs, FaqList } from "./bits";
import { Filters, type FilterState } from "./filters";
import { GoLink, Listing, Pagination, PendingArea, Toolbar } from "./listing";
import { Grid } from "./product-card";
import { Pic } from "../ui/pic";
type Chip = { name: string; path: string; count: number };
/** Category, brand and tag pages: compact hero, filter panel beside the products,
    toolbar with grid/list + showing count + sort. Plain server HTML; only the
    listing transition, filter panel and view toggle are client pieces. */
export async function ListPage({ trail, title, intro, chips, data, page, base, filter, body, faqs, facets, state, tagline, heroImage, query }: {
  trail: { name: string; path: string }[]; title: string; intro: string; chips: Chip[];
  data: { items: ProductCard[]; total: number; pages: number }; page: number; base: string; filter: string;
  body?: string; faqs?: Faq[]; facets?: Facets; state?: FilterState; tagline?: string; heroImage?: string | null; query?: string;
}) {
  const [tree, brands] = await Promise.all([getTree(), allBrands()]);
  const from = data.total ? (page - 1) * 24 + 1 : 0, to = from + data.items.length - 1;
  const set = new URLSearchParams(filter), here = state?.category ?? set.get("category") ?? "", top = here.split("/")[0];
  /* Sidebar shows real shop categories only: no Services (that lives on lockshield.ae) and no near-empty top-level groups. */
  const cats = tree.filter((c) => c.count >= 5 && c.path !== "services").flatMap((c) => [{ path: c.path, name: c.name, n: c.count, sub: false }, ...(c.path === top ? c.children.filter((k) => k.count).map((k) => ({ path: k.path, name: shortGroup(k.name), n: k.count, sub: true })) : [])]);
  const links = [{ path: "", name: "All categories", n: 0, href: "/shop/", on: !here }, ...cats.map((c) => ({ ...c, href: `/product-category/${c.path}/`, on: c.path === here }))];
  const f: FilterState = state ?? { q: set.get("q") ?? "", category: here, brand: set.get("brand") ?? "", min: "", max: "", stock: false, sort: "popular" };
  const panel = <Filters key={JSON.stringify(f)} f={f} brands={brands} categories={cats} links={links} facets={facets} basePath={base} />;
  const img = heroImage ?? data.items.find((p) => p.image)?.image?.key ?? null;
  return <><Crumbs items={trail} /><main className="wrap"><Listing>
    {/* Text and picture are grid columns, never layers: the old absolute picture (from md)
        and tagline (from xl) sat on top of the intro, truncating it mid-word. */}
    <section className={`grid overflow-hidden rounded-2xl border border-line bg-gradient-to-r from-redt/70 via-soft to-soft ${img ? "md:grid-cols-[minmax(0,1fr)_10rem] lg:grid-cols-[minmax(0,1fr)_13rem]" : ""}`}>
      <div className="flex min-w-0 items-start gap-3.5 p-4 sm:p-5">
        <span aria-hidden className="hidden shrink-0 place-items-center rounded-2xl bg-red p-2.5 text-white shadow-[0_10px_24px_-10px_rgb(211_19_31/.7)] sm:grid"><ShieldCheck size={30} /></span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3"><h1 className="h-page">{title}{page > 1 && <span className="tracking-tight">, page {page}</span>}</h1>
            {data.total > 0 && <p className="text-[.9375rem] text-mut">({data.total.toLocaleString("en-US")} {data.total === 1 ? "product" : "products"})</p>}</div>
          {page === 1 && intro && <p className="mt-1 max-w-[75ch] leading-snug">{intro}</p>}
          {tagline && <p aria-hidden className="mt-2 hidden text-lg font-semibold tracking-tight 2xl:block">{tagline}</p>}
        </div>
      </div>
      {img && <span aria-hidden className="hidden min-w-0 items-center justify-center p-3 md:flex"><Pic k={img} alt="" first sizes="220px" className="max-h-36 w-full object-contain mix-blend-multiply lg:max-h-44" /></span>}
    </section>
    {chips.length > 0 && <nav aria-label="Smaller groups" className="mt-2.5 flex flex-wrap gap-2 lg:hidden">{chips.map((c) => <GoLink key={c.path} href={c.path} className="press group inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-soft px-4 font-medium text-ink transition-colors duration-150 hover:bg-grey hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red/50 motion-reduce:transition-none">{shortGroup(c.name)}<span className="rounded-full bg-white/70 px-1.5 py-0.5 text-xs font-normal text-mut tabular-nums">{c.count.toLocaleString("en-US")}</span></GoLink>)}</nav>}
    <div className="mt-3 grid gap-5 lg:mt-4 lg:grid-cols-[16rem_1fr] lg:items-start">
      <aside aria-label="Filters" className="no-bar max-lg:hidden lg:sticky lg:top-[3.75rem] lg:max-h-[calc(100dvh-4.5rem)] lg:overflow-y-auto lg:px-0.5 lg:py-0.5">{panel}</aside>
      <div className="min-w-0">
        <details className="group relative mb-3 lg:hidden"><summary className="btn btn-tint w-full !min-h-11"><SlidersHorizontal size={18} aria-hidden />Filter products</summary>
          <div className="absolute inset-x-0 z-20 mt-2 shadow-[0_24px_60px_-18px_rgb(15_16_19/.4)]">{panel}</div></details>
        <Toolbar from={from} to={to} total={data.total} sort={f.sort} sortFilter={state ? undefined : filter} />
        <PendingArea>{data.total ? <Grid items={data.items} /> : <div className="rounded-card bg-soft p-5"><p className="text-lg font-medium">No products here yet.</p><p className="mt-1">Tell us what you need and we send a price.</p><Link href="/request-a-quote/" className="btn btn-red mt-3">Ask us for a price</Link></div>}
          <Pagination page={page} pages={data.pages} base={base} query={query} /></PendingArea>
      </div>
    </div></Listing>
    {page === 1 && body && <section className="sec"><div className="prose columns-1 gap-10 lg:columns-2" dangerouslySetInnerHTML={{ __html: body }} /></section>}
    {page === 1 && !!faqs?.length && <section className="sec"><h2 className="h-title mb-3">Questions and answers</h2><FaqList items={faqs} /></section>}</main></>;
}
