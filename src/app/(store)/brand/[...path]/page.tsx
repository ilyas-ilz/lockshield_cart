import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ListPage } from "@/components/store/list-page";
import { parsePagePath } from "@/core/paging";
import { getBrand, listCached } from "@/server/cached";
import { pageMeta } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ path: string[] }> };
async function load(path: string[]) { const p = parsePagePath(path); if (!p) return null; if ("redirect" in p) return p; const b = await getBrand(p.base.join("/")); return b ? { b, page: p.page } : null; }
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await load((await params).path); if (!r || "redirect" in r) return {}; const { b, page } = r;
  return pageMeta({ title: page > 1 ? `${b.name}, page ${page} | Lock Shield Cart` : b.seo.title || `${b.name} fire safety products in the UAE | Lock Shield Cart`, description: page > 1 ? `Page ${page} of ${b.name} products at Lock Shield Cart.` : b.seo.description || `Buy ${b.name} products in Dubai and the UAE. ${b.count} items with prices in AED. Free delivery over AED 1,000.`, path: `/brand/${b.path}/` + (page > 1 ? `page/${page}/` : ""), index: b.count >= 5 });
}
export default async function BrandPage({ params }: P) {
  const r = await load((await params).path); if (!r) notFound(); if ("redirect" in r) permanentRedirect(`/brand/${r.redirect}/`);
  const { b, page } = r, data = await listCached({ brandSlug: b.slug, page }); if (page > data.pages) notFound();
  return <ListPage trail={[{ name: "Shop", path: "/shop/" }, { name: b.name, path: `/brand/${b.path}/` }]} title={b.name} intro={b.count ? `${b.count.toLocaleString("en-US")} ${b.name} ${b.count === 1 ? "product" : "products"} with prices in AED, delivered across the UAE.` : `We can still order ${b.name} parts for you. Send us the part number.`} chips={[]} data={data} page={page} base={`/brand/${b.path}/`} filter={`brand=${b.slug}`} />;
}
