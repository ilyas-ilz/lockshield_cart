import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ListPage } from "@/components/store/list-page";
import { parsePagePath } from "@/core/paging";
import { getTag, listCached } from "@/server/cached";
import { pageMeta } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ path: string[] }> };
async function load(path: string[]) { const p = parsePagePath(path.map((x) => decodeURIComponent(x))); if (!p) return null; if ("redirect" in p) return p; const t = p.base.length === 1 ? await getTag(p.base[0]!) : null; return t ? { t, page: p.page } : null; }
export async function generateMetadata({ params }: P): Promise<Metadata> { const r = await load((await params).path); if (!r || "redirect" in r) return {}; const { t, page } = r; return pageMeta({ title: `${t.name}${page > 1 ? `, page ${page}` : ""} | Lock Shield Cart`, description: `${t.count} products for ${t.name} at Lock Shield Cart, UAE.`, path: `/product-tag/${t._id}/` + (page > 1 ? `page/${page}/` : ""), index: t.count >= 5 }); }
export default async function TagPage({ params }: P) {
  const r = await load((await params).path); if (!r) notFound(); if ("redirect" in r) permanentRedirect(`/product-tag/${r.redirect}/`);
  const { t, page } = r; if (t.onlyProduct) permanentRedirect(`/product/${t.onlyProduct}/`);
  const data = await listCached({ tagSlug: t._id, page }); if (page > data.pages) notFound();
  return <ListPage trail={[{ name: "Shop", path: "/shop/" }, { name: t.name, path: `/product-tag/${t._id}/` }]} title={t.name} intro="" chips={[]} data={data} page={page} base={`/product-tag/${t._id}/`} filter={`q=${encodeURIComponent(t.name)}`} />;
}
