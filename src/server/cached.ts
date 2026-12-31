import "server-only";
import { defaultSettings } from "./default-settings";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import * as cat from "./repos/catalog";
import { col } from "./db";
import { guideTopic, shortGroup } from "@/core/shelf";
import { isHeldBack } from "@/core/indexing";
import type { Section } from "@/core/sections";
import type { Article, Brand, Product, Seo, Settings } from "./types";

/** Saved data is JSON, so dates come back as text. */
const keep = <A extends unknown[], T>(name: string, fn: (...a: A) => Promise<T>, tags: (...a: A) => string[]) => cache(async (...a: A) => { const full = await filled(); return unstable_cache(fn, [name, full ? "shop" : "empty"], { tags: tags(...a), revalidate: full ? 3600 : 5 })(...a); });
/** Until the shop is copied in, answers are kept for five seconds only. So the products appear by themselves, without a restart. The settings are copied last. */
let hasShop = false;
const filled = cache(async () => (hasShop ||= (await Promise.all([col<Settings>("settings").findOne({ _id: "site" }, { projection: { _id: 1 } }), col("products").findOne({}, { projection: { _id: 1 } })])).every(Boolean)));

class EmptyShop extends Error {}
/** Throws when the shop is missing, so an empty answer is never remembered for an hour. */
/* Saved settings can still carry the old Hor Al Anz office and internal /services/ menu links. The office is Abu Hail G69 now and services live on lockshield.ae (this shop supplies equipment), so the storefront reads corrected values until Settings is re-saved in admin. Admin itself still shows the saved values, so the stale fields stay visible there to fix. */
const cleanSettings = (s: Settings): Settings => { const oldOffice = /hor al anz|al zarooni/i.test(s.address ?? ""), d = defaultSettings(); return { ...s, defaultMarginBps: s.defaultMarginBps ?? 2500, ...(oldOffice ? { address: d.address, mapUrl: d.mapUrl } : {}), headerMenu: (s.headerMenu ?? []).filter((l) => !l.href.startsWith("/services")), footerMenus: (s.footerMenus ?? []).map((m) => ({ ...m, links: m.links.map((l) => l.href.startsWith("/services") ? { ...l, href: "https://lockshield.ae" } : l) })) }; };
const storedSettings = keep("settings", async () => { const s = await col<Settings>("settings").findOne({ _id: "site" }); if (!s) throw new EmptyShop("EMPTY_SHOP"); return cleanSettings(s); }, () => ["settings"]); /* settings saved before defaultMarginBps read as 25% profit on cost */
let told = false;
/** A new, empty database gets the starting settings and one clear line in the log. A database that cannot be reached still fails. */
/** Found things are remembered; a made-up address is not, so nobody can fill the store with empty answers. */
class NotThere extends Error {}
const found = <A extends unknown[], T>(name: string, fn: (...a: A) => Promise<T | null>, tags: (...a: A) => string[]) => { const kept = keep(name, async (...a: A) => { const r = await fn(...a); if (r === null) throw new NotThere("NOT_THERE"); return r as T; }, tags); return async (...a: A): Promise<T | null> => { try { return await kept(...a); } catch (e) { if (/NOT_THERE/.test((e as Error).message)) return null; throw e; } }; };
export const getSettings = async (): Promise<Settings> => { try { return await storedSettings(); } catch (e) { if (!/EMPTY_SHOP/.test((e as Error).message)) throw e; if (!told) { told = true; console.warn("The shop database is empty, so the website shows no products yet. To fill it, run: npm run copy-to-live"); } return defaultSettings(); } };
export const getProduct = found("product", async (slug: string) => (await cat.getProduct(slug)) as Product | null, (s) => [`product:${s}`, "products"]);
export const getRelated = keep("related", (id: number, categoryIds: number[]) => cat.related({ _id: id, categoryIds, brandSlug: null }, 8), () => ["products"]);
export const getCategory = found("category", (path: string) => cat.getCategoryByPath(path), () => ["categories"]);
export const getChildren = keep("children", async (id: number) => (await cat.categories().find({ parentId: id, count: { $gt: 0 } }, { projection: { name: 1, path: 1, count: 1 } }).sort({ count: -1 }).toArray()) as unknown as { _id: number; name: string; path: string; count: number }[], () => ["categories"]);
export const getTrail = keep("trail", async (path: string) => { const parts = path.split("/"), all = parts.map((_, i) => parts.slice(0, i + 1).join("/")); const rows = await cat.categories().find({ path: { $in: all } }, { projection: { name: 1, path: 1 } }).toArray(); return all.flatMap((p) => rows.filter((r) => r.path === p).map((r) => ({ name: r.name, path: r.path }))); }, () => ["categories"]);
export const getTree = keep("tree", () => cat.getCategoryTree(), () => ["categories"]);
export type Group = { name: string; path: string; count: number; image: string | null; children: { name: string; path: string; count: number }[] };
/** The main categories for menus and tiles: a short name, one photo and the groups inside. */
export const getGroups = keep("groups", async (): Promise<Group[]> => Promise.all((await cat.getCategoryTree()).filter((c) => c.count >= 5 && c.path !== "services").map(async (c) => {
  const pic = c.imageKey ?? (await cat.listProducts({ categoryId: c._id, page: 1 })).items.find((p) => p.image)?.image?.key ?? null;
  return { name: c.name.replace(/ Products$/, ""), path: c.path, count: c.count, image: pic, children: c.children.filter((k) => k.count).map((k) => ({ name: shortGroup(k.name), path: k.path, count: k.count })) };
})), () => ["categories", "products"]);
export const getBrand = found("brand", (path: string) => cat.getBrandByPath(path), () => ["brands"]);
export const getTopBrands = keep("top-brands", async (n: number) => (await cat.brands().find({ count: { $gte: 5 } } /* homepage links only indexable brand pages; thin brands under 5 products are noindex */, { projection: { name: 1, path: 1, slug: 1, count: 1 } }).sort({ count: -1 }).limit(n).toArray()) as Pick<Brand, "_id" | "name" | "path" | "slug" | "count">[], () => ["brands"]);
export const getTag = found("tag", (slug: string) => cat.getTag(slug), () => ["products"]);
/** Typed words, typed prices and far-away pages are endless, so those lists are worked out fresh and not stored. */
const endless = (f: Partial<cat.ListFilter>) => !!f.q || f.minFils !== undefined || f.maxFils !== undefined || (f.page ?? 1) > 200;
const listKept = keep("list", (f: cat.ListFilter) => cat.listProducts(f), () => ["products"]), facetsKept = keep("facets", (f: Omit<cat.ListFilter, "page" | "sort">) => cat.facetCounts(f), () => ["products"]);
export const listCached = (f: cat.ListFilter) => (endless(f) ? cat.listProducts(f) : listKept(f));
export const facetsCached = (f: Omit<cat.ListFilter, "page" | "sort">) => (endless(f) ? cat.facetCounts(f) : facetsKept(f));
export const getCards = keep("cards", (ids: number[]) => cat.cardsByIds(ids), () => ["products"]);
export const categoryCounts = keep("counts", async () => Object.fromEntries((await cat.categories().find({}, { projection: { path: 1, count: 1 } }).toArray()).map((c) => [c.path, c.count])) as Record<string, number>, () => ["categories"]);
export const getArticle = found("article", async (slug: string) => (await col<Article>("articles").findOne({ _id: slug, status: "live" })) as Article | null, (s) => [`article:${s}`]);
/** Products that fit a guide, found by the words in its title. Without a fitting group, the popular ones. */
export const getGuideProducts = keep("guide-products", async (title: string) => { const all = (await cat.categories().find({ count: { $gte: 3 } }, { projection: { name: 1, path: 1, count: 1 } }).toArray()).filter((c) => !c.path.startsWith("services")), t = guideTopic(title, all), l = await cat.listProducts({ categoryId: t?._id, inStock: true, page: 1 }); return { name: t?.name ?? "", path: t?.path ?? "", items: l.items.filter((p) => p.image && p.priceFils !== null).slice(0, 8) }; }, () => ["categories", "products"]);
export type ArticleCard = Pick<Article, "_id" | "title" | "excerpt" | "image"> & { date: string };
export const listArticles = keep("articles", async (page: number, size: number) => {
  /* Test guides and "-2" duplicates are not listed (see core/indexing); the articles
     themselves stay reachable by address until the owner decides their final handling. */
  const c = col<Article>("articles"), ids = (await c.find({ status: "live" }, { projection: { _id: 1 } }).toArray()).map((a) => a._id), live = new Set(ids), held = ids.filter((id) => isHeldBack(id, live)), shown = { status: "live" as const, _id: { $nin: held } };
  const [items, total] = await Promise.all([c.find(shown, { projection: { title: 1, excerpt: 1, image: 1, date: 1 } }).sort({ date: -1, _id: 1 }).skip((page - 1) * size).limit(size).toArray(), c.countDocuments(shown)]);
  return { items: items as unknown as ArticleCard[], pages: Math.max(1, Math.ceil(total / size)), total };
}, () => ["articles"]);
export type PageDoc = { _id: string; title: string; published: { sections: Section[]; seo: Seo; at: string; by: string } | null };
export const getPage = found("page", async (slug: string) => (await col<any>("pages").findOne({ _id: slug, published: { $ne: null } }, { projection: { title: 1, published: 1 } })) as PageDoc | null, (s) => [`page:${s}`]);
/** The deepest category a product is in, with its parents, for the breadcrumb. */
export const getProductTrail = async (ids: number[]) => { const p = await deepest(ids); return p ? getTrail(p) : []; };
const deepest = keep("deepest", async (ids: number[]) => (await cat.categories().find({ _id: { $in: ids } }, { projection: { path: 1 } }).toArray()).map((c) => c.path).sort((a, b) => b.split("/").length - a.split("/").length || a.localeCompare(b))[0] ?? null, () => ["categories"]);
/** Brands from an address that really exist. When none does, the list is empty, as it would be. */
export async function realBrands(asked: string[]): Promise<string[] | undefined> { if (!asked.length) return undefined; const known = new Set((await allBrands()).map((b) => b.slug)), ok = asked.filter((b) => known.has(b)).sort(); return ok.length ? ok : ["-"]; }
export const allBrands = keep("all-brands", async () => (await cat.brands().find({ count: { $gt: 0 } }, { projection: { name: 1, slug: 1 } }).sort({ name: 1 }).toArray()).map((b) => ({ slug: b.slug, name: b.name })), () => ["brands"]);
