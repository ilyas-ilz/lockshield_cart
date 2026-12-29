import { isLiveDomain } from "@/env";
import { abs } from "@/server/seo";
export const dynamic = "force-static";
/** Test addresses are closed to search engines. On the live site, AI assistants may read the same pages as Google. */
export const GET = () => new Response(isLiveDomain ? `User-agent: *\nDisallow: /admin/\nDisallow: /api/\nDisallow: /cart/\nDisallow: /checkout/\nDisallow: /order/\nDisallow: /quote/\nDisallow: /preview/\nDisallow: /compare/\nDisallow: /*?q=\nDisallow: /*&q=\nDisallow: /*?*sort=\nDisallow: /*?*min=\nDisallow: /*?*max=\n\nSitemap: ${abs("/sitemap.xml")}\n` : "User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
