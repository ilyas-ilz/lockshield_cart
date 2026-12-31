import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Sections } from "@/components/sections";
import { Crumbs, FaqList } from "@/components/store/bits";
import { day, GuideCard } from "@/components/store/guide-card";
import { ProductCard } from "@/components/store/product-card";
import { JsonLd } from "@/components/ui/json-ld";
import { Pic } from "@/components/ui/pic";
import { duplicateBase, isTestSlug } from "@/core/indexing";
import { getArticle, getGuideProducts, getPage, listArticles } from "@/server/cached";
import { articleLd, pageMeta } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ slug: string }> };
const find = async (slug: string) => { if (slug === "home" || !/^[a-z0-9-]{1,200}$/.test(slug)) return null; const page = await getPage(slug); if (page?.published) return { page: { ...page, published: page.published } }; const article = await getArticle(slug); return article ? { article } : null; };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params, f = await find(slug); if (!f) return {};
  /* Safeguard only: test pages and "-2" duplicate guides stay reachable but out of the
     index until the owner picks 301 vs noindex vs keep (see core/indexing). */
  const base = duplicateBase(slug), held = isTestSlug(slug) || (!!base && !!(await getArticle(base)));
  if (f.page) return pageMeta({ title: f.page.published.seo.title || `${f.page.title} | Lock Shield Cart`, description: f.page.published.seo.description, path: `/${slug}/`, index: !held });
  const a = f.article!; return pageMeta({ title: a.seo.title || a.title, description: a.seo.description || a.excerpt, path: `/${slug}/`, image: a.image?.key, type: "article", index: !held });
}
export default async function Page({ params }: P) {
  const { slug } = await params, f = await find(slug); if (!f) notFound();
  if (f.page) return <Sections list={f.page.published.sections} title={f.page.title} />;
  const a = f.article!, [list, fit] = await Promise.all([listArticles(1, 5), getGuideProducts(a.title)]), more = list.items.filter((x) => x._id !== slug).slice(0, 4);
  return <><Crumbs items={[{ name: "Guides", path: "/blog/" }, { name: a.title, path: `/${slug}/` }]} /><main>
    <article className="wrap pt-1"><header><h1 className="h-page">{a.title}</h1><p className="mt-1.5">By Lock Shield Cart, <time dateTime={String(a.date)}>{day(a.date)}</time>{day(a.modified) !== day(a.date) && <>, updated <time dateTime={String(a.modified)}>{day(a.modified)}</time></>}</p></header>
      <div className="mt-3 grid gap-5 lg:mt-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-10"><div className="min-w-0">{a.image && <Pic k={a.image.key} alt={a.image.alt || a.title} first sizes="(max-width: 1023px) 92vw, 860px" className="mb-4 max-h-90 w-full rounded-card object-cover" />}<div className="prose text-[1.0625rem] leading-[1.6]" dangerouslySetInnerHTML={{ __html: a.html }} /></div>
        <aside className="lg:sticky lg:top-3.5 lg:self-start"><div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card bg-amber p-4 lg:px-5"><div className="min-w-52 flex-1"><p className="text-xl leading-tight font-semibold tracking-tight">Need help choosing?</p><p className="mt-1 leading-snug">Tell us about your building. We send a list with prices.</p></div><Link href="/request-a-quote/" className="btn btn-red">Get a price</Link></div>
          {fit.items.length > 0 && <section className="mt-4"><div className="mb-2 flex items-center justify-between gap-4"><h2 className="text-xl leading-tight font-semibold tracking-tight">{fit.name ? "Products for this guide" : "Popular products"}</h2><Link href={fit.path ? `/product-category/${fit.path}/` : "/shop/"} className="inline-flex min-h-11 items-center font-medium text-red hover:underline lg:min-h-8">See all</Link></div><div className="no-bar -mx-4 flex gap-2.5 overflow-x-auto px-4 *:w-[42%] *:shrink-0 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-3.5 lg:px-0 lg:*:w-auto 2xl:grid-cols-4">{fit.items.map((p, i) => <div key={p._id} className={i > 5 ? "lg:max-2xl:hidden" : ""}><ProductCard p={p} /></div>)}</div></section>}</aside></div></article>
    {a.faqs.length > 0 && <section className="wrap sec"><h2 className="h-title mb-3">Questions and answers</h2><FaqList items={a.faqs} /></section>}
    {more.length > 0 && <section className="wrap sec"><h2 className="h-title mb-3">More guides</h2><div className="grid gap-x-2.5 gap-y-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-3.5">{more.map((x) => <GuideCard key={x._id} a={x} />)}</div></section>}</main>
    <JsonLd data={articleLd({ title: a.title, path: `/${slug}/`, image: a.image?.key ?? null, date: String(a.date), modified: String(a.modified), description: a.excerpt })} /></>;
}
