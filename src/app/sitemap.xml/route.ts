import { sitemapIndex } from "@/server/sitemaps";
export const dynamic = "force-static";
export const GET = () => sitemapIndex();
