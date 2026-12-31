import { col } from "../db";
import { effectiveVat, type Vat } from "@/core/pricing";
import { isAvailable, maxQty, showQty, stockLabel, stockState, type StockDefaults } from "@/core/stock";
import { searchFilter } from "@/core/search-terms";
import type { Facets } from "@/core/list-filters";
import { splitSpecs, shortGroup } from "@/core/shelf";
import type { Brand, Category, CompareProduct, Product, ProductCard, Settings, Tag } from "../types";

export const PAGE = 24;
export const products = () => col<Product>("products");
export const categories = () => col<Category>("categories");
export const brands = () => col<Brand>("brands");
export const tags = () => col<Tag>("tags");

/* Named fields only: costFils/marginBps/priceOverride are staff-only and must never reach a card. */
const cardFields = { slug: 1, name: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1, vatBpsOverride: 1, pricesIncludeVatOverride: 1, images: { $slice: 1 } } as const;
const FALLBACK_VAT: Vat = { vatBps: 500, pricesIncludeVat: false };
/** Shop default VAT, for resolving card VAT. Kept here (not via orders.ts) to avoid an import cycle. */
export const shopVat = async (): Promise<Vat> => { const s = await col<Settings>("settings").findOne({ _id: "site" }, { projection: { vatBps: 1, pricesIncludeVat: 1 } }); return s ? { vatBps: s.vatBps, pricesIncludeVat: s.pricesIncludeVat } : FALLBACK_VAT; };
export const shopStockDefaults = async (): Promise<StockDefaults> => { const s = await col<Settings>("settings").findOne({ _id: "site" }, { projection: { showStockQtyDefault: 1, defaultLowStockAt: 1 } }); return { showStockQty: s?.showStockQtyDefault ?? false, lowStockAt: s?.defaultLowStockAt ?? 5 }; };
export const toCard = (p: any, d: Vat = FALLBACK_VAT, sd: StockDefaults = {}): ProductCard => { const v = effectiveVat(p, d), st = stockState(p, sd); return { _id: p._id, slug: p.slug, name: p.name, sku: p.sku ?? null, brand: p.brand, priceFils: p.priceFils, wasFils: p.wasFils, inStock: isAvailable(p), image: p.images?.[0] ?? null, vatBps: v.vatBps, pricesIncludeVat: v.pricesIncludeVat, stockLabel: stockLabel(p, sd), stockState: st === "low" ? "low" : st === "in" || st === "untracked-in" ? "in" : "out", /* The exact number leaves the server only when the shop chose to show it. */ maxQty: showQty(p, sd) ? maxQty(p) : null }; };

/* Exclusion projection, so the staff-only cost fields are listed explicitly: without this they
   would be loaded (and cached) with every public product page. */
export const getProduct = (slug: string) => products().findOne({ slug, hidden: false }, { projection: { terms: 0, sourceImages: 0, costFils: 0, marginBps: 0, priceOverride: 0 } });

export type ListFilter = { q?: string; categoryId?: number; brandSlug?: string; brandSlugs?: string[]; tagSlug?: string; minFils?: number; maxFils?: number; inStock?: boolean; availability?: "in" | "request"; sort?: "popular" | "low" | "high" | "name"; page: number };
/** The category itself plus everything below it. */
export async function categoryIds(id: number): Promise<number[]> {
  const all = await categories().find({}, { projection: { parentId: 1 } }).toArray(), out = [id];
  for (let i = 0; i < out.length; i++) for (const c of all) if (c.parentId === out[i] && !out.includes(c._id)) out.push(c._id);
  return out;
}
export async function productFilter(f: Omit<ListFilter, "page">) {
  const w: Record<string, unknown> = { hidden: false, ...searchFilter(f.q ?? "") };
  if (f.categoryId !== undefined) w.categoryIds = { $in: await categoryIds(f.categoryId) };
  const slugs = f.brandSlugs?.length ? f.brandSlugs : f.brandSlug ? [f.brandSlug] : [];
  if (slugs.length === 1) w.brandSlug = slugs[0]; else if (slugs.length > 1) w.brandSlug = { $in: slugs };
  if (f.tagSlug) w.tagSlugs = f.tagSlug;
  if (f.availability) w.inStock = f.availability === "in"; else if (f.inStock) w.inStock = true;
  if (f.minFils !== undefined || f.maxFils !== undefined) w.priceFils = { ...(f.minFils !== undefined && { $gte: f.minFils }), ...(f.maxFils !== undefined && { $lte: f.maxFils }) };
  return w;
}
const SORT: Record<string, Record<string, 1 | -1>> = { popular: { sort: 1, _id: 1 }, name: { name: 1, _id: 1 } };
export async function listProducts(f: ListFilter): Promise<{ items: ProductCard[]; total: number; pages: number }> {
  const w = await productFilter(f);
  const [rows, total, vat, sd] = await Promise.all([
    f.sort === "low" || f.sort === "high"
      ? products().aggregate([{ $match: w }, { $addFields: { ask: { $eq: ["$priceFils", null] } } }, { $sort: { ask: 1, priceFils: f.sort === "low" ? 1 : -1, _id: 1 } }, { $skip: (f.page - 1) * PAGE }, { $limit: PAGE }, { $project: { slug: 1, name: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1, vatBpsOverride: 1, pricesIncludeVatOverride: 1, images: { $slice: ["$images", 1] } } }]).toArray()
      : products().find(w as any, { projection: cardFields }).sort(SORT[f.sort ?? "popular"]!).skip((f.page - 1) * PAGE).limit(PAGE).toArray(),
    products().countDocuments(w as any),
    shopVat(), shopStockDefaults(),
  ]);
  return { items: rows.map((r) => toCard(r, vat, sd)), total, pages: Math.max(1, Math.ceil(total / PAGE)) };
}
export async function cardsByIds(ids: number[]): Promise<ProductCard[]> {
  const [rows, vat, sd] = await Promise.all([products().find({ _id: { $in: ids }, hidden: false }, { projection: cardFields }).toArray(), shopVat(), shopStockDefaults()]);
  return ids.flatMap((id) => rows.filter((r) => r._id === id).map((r) => toCard(r, vat, sd)));
}
/** Compare columns in the order asked. Named fields only: costFils/marginBps/priceOverride
    are never projected, exactly like cards. Specs come from the description lines the
    product page already shows (splitSpecs); a product with none simply has no spec rows. */
export async function compareProducts(ids: number[]): Promise<CompareProduct[]> {
  if (!ids.length) return [];
  const fields = { slug: 1, name: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1, categoryIds: 1, summaryHtml: 1, descriptionHtml: 1, vatBpsOverride: 1, pricesIncludeVatOverride: 1, images: { $slice: 1 } } as const;
  const [rows, vat, sd] = await Promise.all([products().find({ _id: { $in: ids }, hidden: false }, { projection: fields }).toArray(), shopVat(), shopStockDefaults()]);
  const catIds = [...new Set(rows.flatMap((r) => r.categoryIds ?? []))];
  const cats = catIds.length ? await categories().find({ _id: { $in: catIds } }, { projection: { name: 1, path: 1 } }).toArray() : [];
  const byId = new Map(cats.map((c) => [c._id, c]));
  return ids.flatMap((id) => rows.filter((r) => r._id === id).map((r) => {
    const cat = (r.categoryIds ?? []).map((c) => byId.get(c)).filter(Boolean).sort((a, b) => b!.path.length - a!.path.length)[0];
    const spec = splitSpecs(r.descriptionHtml && r.descriptionHtml !== r.summaryHtml ? r.descriptionHtml : "");
    return { ...toCard(r, vat, sd), category: cat ? shortGroup(cat.name) : null, categoryPath: cat?.path ?? null,
      specs: spec.rows.filter(([k]) => !/^(brand|sku|part number|category|availability)$/i.test(k.trim())) };
  }));
}
export async function related(p: Pick<Product, "_id" | "categoryIds" | "brandSlug">, n = 4) {
  const [rows, vat, sd] = await Promise.all([products().find({ _id: { $ne: p._id }, hidden: false, categoryIds: { $in: p.categoryIds } }, { projection: cardFields }).sort({ sort: 1, _id: 1 }).limit(n).toArray(), shopVat(), shopStockDefaults()]);
  return rows.map((r) => toCard(r, vat, sd));
}

/** Real filter counts for the current context. Each facet excludes its own dimension
    (brand counts ignore the brand tick, price bounds ignore the price range, availability
    counts ignore availability) but respects category/search/tag and the other filters,
    so numbers never promise products the other filters have already removed. */
export async function facetCounts(f: Omit<ListFilter, "page" | "sort">): Promise<Facets> {
  const [brandW, priceW, availW] = await Promise.all([
    productFilter({ ...f, brandSlug: undefined, brandSlugs: undefined }),
    productFilter({ ...f, minFils: undefined, maxFils: undefined }),
    productFilter({ ...f, availability: undefined, inStock: undefined }),
  ]);
  const [brandRows, priceRows, availRows] = await Promise.all([
    products().aggregate<{ _id: string; name: string | null; count: number }>([
      { $match: { ...brandW, brandSlug: { $nin: [null, ""] } } },
      { $group: { _id: "$brandSlug", name: { $first: "$brand" }, count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } }, { $limit: 60 },
    ]).toArray(),
    products().aggregate<{ _id: null; minFils: number; maxFils: number }>([
      { $match: { ...priceW, priceFils: { $ne: null } } },
      { $group: { _id: null, minFils: { $min: "$priceFils" }, maxFils: { $max: "$priceFils" } } },
    ]).toArray(),
    products().aggregate<{ _id: boolean; count: number }>([
      { $match: availW }, { $group: { _id: "$inStock", count: { $sum: 1 } } },
    ]).toArray(),
  ]);
  return {
    brands: brandRows.map((b) => ({ slug: b._id, name: b.name || b._id, count: b.count })),
    price: priceRows[0] ? { minFils: priceRows[0].minFils, maxFils: priceRows[0].maxFils } : null,
    availability: { inStock: availRows.find((a) => a._id === true)?.count ?? 0, request: availRows.find((a) => a._id === false)?.count ?? 0 },
  };
}
export const getCategoryByPath = (path: string) => categories().findOne({ path });
export const getBrandByPath = (path: string) => brands().findOne({ path });
export const getTag = (slug: string) => tags().findOne({ _id: slug });
export type CategoryNode = Pick<Category, "_id" | "name" | "path" | "count" | "imageKey"> & { children: CategoryNode[] };
export async function getCategoryTree(): Promise<CategoryNode[]> {
  const all = await categories().find({}, { projection: { name: 1, path: 1, count: 1, imageKey: 1, parentId: 1 } }).sort({ count: -1, name: 1 }).toArray();
  const node = (id: number): CategoryNode[] => all.filter((c) => c.parentId === id).map((c) => ({ _id: c._id, name: c.name, path: c.path, count: c.count, imageKey: c.imageKey, children: node(c._id) }));
  return node(0);
}
/** One product photo for every category that has none of its own. A parent borrows from the groups inside it. */
export async function categoryPhotos(): Promise<Record<string, string>> {
  const [all, rows] = await Promise.all([categories().find({}, { projection: { path: 1 } }).toArray(), products().aggregate<{ _id: number; k: string }>([{ $match: { hidden: false, "images.0": { $exists: true } } }, { $sort: { sort: 1, _id: 1 } }, { $project: { categoryIds: 1, k: { $first: "$images.key" } } }, { $unwind: "$categoryIds" }, { $group: { _id: "$categoryIds", k: { $first: "$k" } } }]).toArray()]);
  const own = new Map(rows.map((r) => [r._id, r.k])), out: Record<string, string> = {};
  for (const c of all) { const k = own.get(c._id) ?? all.filter((x) => x.path.startsWith(c.path + "/")).map((x) => own.get(x._id)).find(Boolean); if (k) out[c.path] = k; }
  return out;
}
/** Recount after products move between categories or brands. A parent includes its children. */
export async function refreshCounts() {
  const [all, rows] = await Promise.all([categories().find({}, { projection: { parentId: 1, count: 1 } }).toArray(), products().find({ hidden: false }, { projection: { categoryIds: 1 } }).toArray()]);
  const parent = new Map(all.map((c) => [c._id, c.parentId])), n = new Map<number, number>();
  for (const r of rows) { const up = new Set<number>(); for (const id of r.categoryIds ?? []) for (let at: number | undefined = id; at && parent.has(at) && !up.has(at); at = parent.get(at)) up.add(at); for (const id of up) n.set(id, (n.get(id) ?? 0) + 1); }
  const changed = all.filter((c) => c.count !== (n.get(c._id) ?? 0)); if (changed.length) await categories().bulkWrite(changed.map((c) => ({ updateOne: { filter: { _id: c._id }, update: { $set: { count: n.get(c._id) ?? 0 } } } })));
  const by = await products().aggregate<{ _id: string; n: number }>([{ $match: { hidden: false, brandSlug: { $ne: null } } }, { $group: { _id: "$brandSlug", n: { $sum: 1 } } }]).toArray();
  await brands().updateMany({}, { $set: { count: 0 } });
  for (const b of by) await brands().updateOne({ slug: b._id }, { $set: { count: b.n } });
}
