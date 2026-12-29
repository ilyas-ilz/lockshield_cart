import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sections } from "@/components/sections";
import { Crumbs } from "@/components/store/bits";
import { JsonLd } from "@/components/ui/json-ld";
import { getPage } from "@/server/cached";
import { pageMeta, serviceLd } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ path?: string[] }> };
const slugOf = (p?: string[]) => ["services", ...(p ?? [])].join("/");
export async function generateMetadata({ params }: P): Promise<Metadata> { const s = slugOf((await params).path), p = await getPage(s); return p?.published ? pageMeta({ title: p.published.seo.title || p.title, description: p.published.seo.description, path: `/${s}/` }) : {}; }
export default async function Service({ params }: P) {
  const { path = [] } = await params, s = slugOf(path), p = await getPage(s); if (!p?.published) notFound();
  const parent = path.length > 1 ? await getPage(slugOf(path.slice(0, 1))) : null;
  return <>{path.length > 0 && <Crumbs items={[{ name: "Services", path: "/services/" }, ...(parent ? [{ name: parent.title, path: `/services/${path[0]}/` }] : []), { name: p.title, path: `/${s}/` }]} />}<Sections list={p.published.sections} title={p.title} />{path.length > 0 && <JsonLd data={serviceLd({ name: p.title, description: p.published.seo.description ?? "", path: `/${s}/` })} />}</>;
}
