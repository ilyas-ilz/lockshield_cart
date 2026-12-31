import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound, permanentRedirect } from "next/navigation";
import { GuideCard } from "@/components/store/guide-card";
import { Pagination } from "@/components/store/listing";
import { parsePagePath } from "@/core/paging";
import { listArticles } from "@/server/cached";
import { pageMeta } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ path?: string[] }> };
const num = (path: string[] = []) => { const p = parsePagePath(path); return p && ("redirect" in p || !p.base.length) ? p : null; };
export async function generateMetadata({ params }: P): Promise<Metadata> { const p = num((await params).path), n = p && "page" in p ? p.page : 1; return pageMeta({ title: `Fire safety guides${n > 1 ? `, page ${n}` : ""} | Lock Shield Cart`, description: "Plain guides on fire alarms, extinguishers and fire safety rules for homes and businesses in the UAE.", path: n > 1 ? `/blog/page/${n}/` : "/blog/" }); }
export default async function Blog({ params }: P) {
  const p = num((await params).path); if (!p) notFound(); if ("redirect" in p) permanentRedirect("/blog/");
  const d = await listArticles(p.page, 12); if (p.page > d.pages) notFound();
  return <main className="wrap pt-2.5 lg:pt-3.5"><div className="py-2 lg:py-3"><h1 className="h-page">Fire safety guides</h1><p className="mt-1.5 max-w-[60ch]">{p.page > 1 ? `Page ${p.page} of ${d.pages}` : "Plain answers on alarms, extinguishers and keeping a building ready for inspection."}</p></div>{d.items.length ? <div className="mt-2 grid gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{d.items.map((a) => <GuideCard key={a._id} a={a} H="h2" />)}</div> : <div className="mt-2 rounded-card bg-soft p-5"><p className="text-lg font-medium">No guides here yet.</p><p className="mt-1">Browse the shop, or ask us and we answer on WhatsApp.</p><Link href="/shop/" className="btn btn-red mt-3">Shop products</Link></div>}<Pagination page={p.page} pages={d.pages} base="/blog/" /></main>;
}
