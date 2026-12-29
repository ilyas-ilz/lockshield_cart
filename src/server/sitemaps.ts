import "server-only";
import { imageUrl } from "@/core/media-url";
import { isHeldBack, isServicesPath, isTestSlug } from "@/core/indexing";
import type { Page } from "./repos/pages";
import { brands, categories, products } from "./repos/catalog";
import { col } from "./db";
import { abs } from "./seo";
import type { Article } from "./types";
type Row = { path: string; at?: Date | string | null; images?: string[] };
const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), day = (d: Row["at"]) => (d ? `<lastmod>${new Date(d).toISOString()}</lastmod>` : "");
/** Only addresses that open, may be listed, and have something on them. Test pages,
    "-2" duplicate guides and internal /services/ pages are held back (see core/indexing). */
export const MAPS: Record<string, () => Promise<Row[]>> = {
  pages: async () => { const l = await col<Page>("pages").find({ published: { $ne: null } }, { projection: { "published.at": 1 } }).toArray(); const rows = [...l.filter((p) => !isTestSlug(p._id) && !isServicesPath(p._id)).map((p) => ({ path: p._id === "home" ? "/" : `/${p._id}/`, at: p.published!.at })), { path: "/shop/" }, { path: "/blog/" }]; return [...new Map(rows.map((r) => [r.path, r])).values()]; },
  categories: async () => (await categories().find({ count: { $gt: 0 } }, { projection: { path: 1, updatedAt: 1 } }).sort({ count: -1 }).toArray()).filter((c) => !isServicesPath(c.path)).map((c) => ({ path: `/product-category/${c.path}/`, at: c.updatedAt })),
  brands: async () => (await brands().find({ count: { $gte: 5 } }, { projection: { path: 1, updatedAt: 1 } }).sort({ count: -1 }).toArray()).map((c) => ({ path: `/brand/${c.path}/`, at: c.updatedAt })),
  guides: async () => { const l = await col<Article>("articles").find({ status: "live" }, { projection: { modified: 1, image: 1 } }).sort({ date: -1 }).toArray(), live = new Set(l.map((a) => a._id)); return l.filter((a) => !isHeldBack(a._id, live)).map((a) => ({ path: `/${a._id}/`, at: a.modified, images: a.image ? [a.image.key] : [] })); },
  products: async () => (await products().find({ hidden: false }, { projection: { slug: 1, updatedAt: 1, "images.key": 1 } }).sort({ sort: 1 }).limit(45_000).toArray()).filter((p) => !isTestSlug(p.slug)).map((p) => ({ path: `/product/${p.slug}/`, at: p.updatedAt, images: p.images.map((i) => i.key) })),
};
const xml = (s: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${s}`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
export const sitemapIndex = () => xml(`<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(MAPS).map((n) => `<sitemap><loc>${abs(`/sitemaps/${n}.xml`)}</loc></sitemap>`).join("")}</sitemapindex>`);
export const sitemap = async (n: string) => xml(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${(await MAPS[n]!()).map((r) => `<url><loc>${x(abs(r.path))}</loc>${day(r.at)}${(r.images ?? []).slice(0, 10).map((k) => `<image:image><image:loc>${x(abs(imageUrl(k, 1200)))}</image:loc></image:image>`).join("")}</url>`).join("\n")}</urlset>`);
