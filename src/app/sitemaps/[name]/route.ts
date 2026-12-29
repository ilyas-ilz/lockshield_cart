import { MAPS, sitemap } from "@/server/sitemaps";
export const revalidate = 3600; export const dynamic = "force-static"; export const dynamicParams = true;
export const generateStaticParams = () => [];
export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) { const n = (await params).name.replace(/\.xml$/, ""); return Object.hasOwn(MAPS, n) ? sitemap(n) : new Response("Not found", { status: 404 }); }
