import type { ClientSession } from "mongodb";
import { clampPage } from "@/core/paging";
import { searchFilter, searchTerms } from "@/core/search-terms";
import { slugify } from "@/core/slug";
import { validCostFils, validMarginBps, validVatBps } from "@/core/pricing";
import { validQty } from "@/core/stock";
import { hasSpecs } from "@/core/readiness";
import type { PriceRow } from "@/core/prices-csv";
import { ObjectId } from "mongodb";
import { col, inTransaction } from "../db";
import type { Product } from "../types";
import { brands, categories, categoryIds, products } from "./catalog";
import { Conflict } from "./orders";
import { movements } from "./stock";
import { addRedirect, freeAddress } from "./content";
export const NEEDS = { all: "All", low: "Low stock", out: "Out of stock", tracked: "Tracked stock", untracked: "Stock not tracked", price: "No price", photo: "No photo", sku: "No part number", brand: "No brand", specs: "No specs", text: "No description", hidden: "Hidden" } as const; export type Need = keyof typeof NEEDS;
/* Data-quality gaps are counted on visible products only: a hidden product is not
   missing anything a customer can see. "specs" has no field to query (spec lines live
   in the description, see hasSpecs), so it is resolved in code below. */
const WHERE: Record<Need, object> = { all: {}, tracked: { trackStock: true }, out: { trackStock: true, stockQty: { $type: "number", $lte: 0 } }, low: { trackStock: true, stockQty: { $gt: 0 }, $expr: { $lte: ["$stockQty", { $ifNull: ["$lowStockAt", 5] }] } }, untracked: { hidden: false, $nor: [{ trackStock: true, stockQty: { $type: "number" } }] }, price: { hidden: false, priceFils: null }, photo: { hidden: false, "images.0": { $exists: false } }, sku: { hidden: false, $or: [{ sku: null }, { sku: "" }] }, brand: { hidden: false, $or: [{ brand: null }, { brand: "" }, { brandGuessed: true }] }, specs: { hidden: false }, text: { hidden: false, $or: [{ descriptionHtml: "" }, { descriptionHtml: { $exists: false } }, { descriptionHtml: /^\s*$/ }] }, hidden: { hidden: true } };
const LIST_FIELDS = { name: 1, slug: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1, hidden: 1, images: { $slice: 1 } } as const; /* named fields only: cost/margin never leave this list */
/** Ids of visible products whose description really holds spec lines. Only descriptions
    containing a colon can hold "Label: value" lines, so only those are read back. */
async function specOkIds(base: any): Promise<Set<number>> {
  const rows = await products().find({ ...base, hidden: false, descriptionHtml: /:/ }, { projection: { descriptionHtml: 1 } }).toArray();
  return new Set(rows.filter((r) => hasSpecs(r.descriptionHtml)).map((r) => r._id));
}
/** Every tab count in one aggregation over the current search/category, instead of a
    countDocuments per tab. Expressions mirror WHERE above. */
async function needCounts(base: any, specOk: Set<number>): Promise<Record<Need, number>> {
  const vis = { $eq: ["$hidden", false] }, trackedQty = { $and: [{ $eq: ["$trackStock", true] }, { $isNumber: "$stockQty" }] }, sum = (e: object) => ({ $sum: { $cond: [e, 1, 0] } });
  const [row] = await products().aggregate<Record<Need, number>>([{ $match: base }, { $group: { _id: null,
    all: { $sum: 1 }, tracked: sum({ $eq: ["$trackStock", true] }),
    out: sum({ $and: [trackedQty, { $lte: ["$stockQty", 0] }] }),
    low: sum({ $and: [{ $eq: ["$trackStock", true] }, { $gt: ["$stockQty", 0] }, { $lte: ["$stockQty", { $ifNull: ["$lowStockAt", 5] }] }] }),
    untracked: sum({ $and: [vis, { $not: [trackedQty] }] }),
    price: sum({ $and: [vis, { $eq: ["$priceFils", null] }] }),
    photo: sum({ $and: [vis, { $eq: [{ $size: { $ifNull: ["$images", []] } }, 0] }] }),
    sku: sum({ $and: [vis, { $or: [{ $eq: ["$sku", null] }, { $eq: ["$sku", ""] }] }] }),
    brand: sum({ $and: [vis, { $or: [{ $eq: ["$brand", null] }, { $eq: ["$brand", ""] }, { $eq: ["$brandGuessed", true] }] }] }),
    text: sum({ $and: [vis, { $regexMatch: { input: { $ifNull: ["$descriptionHtml", ""] }, regex: "^\\s*$" } }] }),
    hidden: sum({ $eq: ["$hidden", true] }), specs: { $sum: 0 } } }]).toArray();
  const counts = Object.fromEntries((Object.keys(NEEDS) as Need[]).map((k) => [k, row?.[k] ?? 0])) as Record<Need, number>;
  counts.specs = Math.max(0, counts.all - counts.hidden - specOk.size);
  return counts;
}
export async function adminProducts(i: { q: string; need: Need; category: number | null; page: number; per: number }) {
  const base: any = { ...searchFilter(i.q), ...(i.category && { categoryIds: { $in: await categoryIds(i.category) } }) };
  const specOk = await specOkIds(base), counts = await needCounts(base, specOk);
  if (i.need === "specs") {
    const visible = await products().find({ ...base, hidden: false }, { projection: { _id: 1 } }).sort({ sort: 1, _id: 1 }).toArray();
    const gapIds = visible.map((r) => r._id).filter((id) => !specOk.has(id)), kept = clampPage(i.page, gapIds.length, i.per), pageIds = gapIds.slice(kept.skip, kept.skip + i.per);
    const found = pageIds.length ? await products().find({ _id: { $in: pageIds } }, { projection: LIST_FIELDS }).toArray() : [];
    const byId = new Map(found.map((p) => [p._id, p]));
    return { items: pageIds.flatMap((id) => byId.get(id) ?? []), total: gapIds.length, page: kept.page, per: i.per, pages: kept.pages, counts };
  }
  const w: any = { ...WHERE[i.need], ...base }, total = counts[i.need], kept = clampPage(i.page, total, i.per);
  const items = await products().find(w, { projection: LIST_FIELDS }).sort({ sort: 1, _id: 1 }).skip(kept.skip).limit(i.per).toArray();
  return { items, total, page: kept.page, per: i.per, pages: kept.pages, counts };
}
export type ProductInput = Pick<Product, "name" | "slug" | "sku" | "brand" | "priceFils" | "wasFils" | "inStock" | "hidden" | "summaryHtml" | "descriptionHtml" | "categoryIds" | "images" | "seo"> & { costFils?: number | null; marginBps?: number | null; priceOverride?: boolean; vatBpsOverride?: number | null; pricesIncludeVatOverride?: boolean | null; trackStock?: boolean; stockQty?: number | null; lowStockAt?: number | null; showStockQty?: boolean | null }; /* optional so older callers/scripts keep working; the product form always sends them */
/** A brand typed for the first time gets its own page. */
async function brandSlug(name: string | null) { if (!name) return null; const slug = slugify(name), b = await brands().findOne({ $or: [{ slug }, { name }] }); if (b) return b.slug; const last = await brands().find().sort({ _id: -1 }).limit(1).next(); await brands().insertOne({ _id: (last?._id ?? 0) + 1, slug, path: slug, name, count: 0, seo: {}, updatedAt: new Date() }); return slug; }
const check = async (d: ProductInput, id: number | null, old?: string) => {
  if (d.slug !== old && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) throw new Error("Use small letters, numbers and dashes in the web address"); if (await products().findOne({ slug: d.slug, _id: { $ne: id ?? -1 } }, { projection: { _id: 1 } })) throw new Error("Another product already has this web address");
  if (d.sku) { const o = await products().findOne({ sku: d.sku, _id: { $ne: id ?? -1 } }, { projection: { name: 1 } }); if (o) throw new Error(`This part number already belongs to ${o.name}`); } if (d.wasFils !== null && (d.priceFils === null || d.wasFils <= d.priceFils)) throw new Error("The old price must be higher than the price");
  if (d.costFils != null && !validCostFils(d.costFils)) throw new Error("Cost cannot be below zero"); if (d.marginBps != null && !validMarginBps(d.marginBps)) throw new Error("Profit on cost must be between 0% and 1000%"); if (d.vatBpsOverride != null && !validVatBps(d.vatBpsOverride)) throw new Error("VAT for this product must be between 0% and 100%");
  if (d.trackStock && !validQty(d.stockQty)) throw new Error("Quantity on hand must be a whole number, 0 or more"); if (d.lowStockAt != null && !validQty(d.lowStockAt)) throw new Error("Low stock alert must be a whole number, 0 or more");
  if (!d.categoryIds.length) throw new Error("Choose at least one category"); if ((await categories().countDocuments({ _id: { $in: d.categoryIds } })) !== d.categoryIds.length) throw new Error("One of the categories no longer exists");
};
/** `stockWas` is the quantity the form opened with. Orders move stock while a form is open, so an untouched quantity is left out of the save, and a changed one is saved only when nobody moved it meanwhile. */
export async function saveProduct(id: number, version: number, d: ProductInput, by: string, stockWas?: number | null) {
  const old = await products().findOne({ _id: id }); if (!old) throw new Error("Product not found"); await check(d, id, old.slug); const bs = await brandSlug(d.brand), edited = [...new Set([...(old.edited ?? []), ...(Object.keys(d) as (keyof ProductInput)[]).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(old[k]))])];
  const have = old.stockQty ?? null, both = !!d.trackStock && !!old.trackStock, untouched = both && stockWas !== undefined && d.stockQty === stockWas, { stockQty: _q, inStock: _i, ...rest } = d, moved = !!d.trackStock && !untouched && d.stockQty !== have;
  if (both && !untouched && stockWas !== undefined && have !== stockWas) throw new Conflict(`Orders changed the stock of this product to ${have ?? 0} while you had it open. Reload, then change the quantity.`);
  await inTransaction(async (s) => {
    const r = await products().updateOne({ _id: id, version, ...(moved && { stockQty: have }) } as any, { $set: { ...(untouched ? rest : d), brandSlug: bs, brandGuessed: false, terms: searchTerms(d.name, d.sku, d.brand), edited, updatedAt: new Date() }, $inc: { version: 1 } }, { session: s }); if (!r.matchedCount) throw new Conflict("Someone else changed this product. Reload to see their version.");
    if (moved) await movements().insertOne({ _id: new ObjectId().toString(), productId: id, delta: (d.stockQty ?? 0) - (have ?? 0), qtyAfter: d.stockQty ?? 0, kind: "manual", orderId: null, reason: "Product page", by, at: new Date() }, { session: s });
  });
  if (old.slug !== d.slug) { await freeAddress(`product/${d.slug}`); await addRedirect(`product/${old.slug}`, `/product/${d.slug}/`, by); } return old;
}
export async function addProduct(d: ProductInput): Promise<number> {
  await check(d, null); const bs = await brandSlug(d.brand), first = await products().find().sort({ sort: 1 }).limit(1).next();
  for (let i = 0; i < 5; i++) { const _id = ((await products().find().sort({ _id: -1 }).limit(1).next())?._id ?? 0) + 1; try { await products().insertOne({ _id, ...d, brandSlug: bs, brandGuessed: false, sourceImages: [], tagSlugs: [], terms: searchTerms(d.name, d.sku, d.brand), sort: (first?.sort ?? 1) - 1, edited: Object.keys(d), version: 1, updatedAt: new Date() }); await freeAddress(`product/${d.slug}`); return _id; } catch (e) { if ((e as { code?: number }).code !== 11000 || !String((e as Error).message).includes("_id_")) throw e; } }
  throw new Error("Please try again");
}
export type Change = { id: number; name: string; version: number; from: { priceFils: number | null; wasFils: number | null; inStock: boolean }; to: { priceFils: number | null; wasFils: number | null; inStock: boolean } };
/** Works out what a price file would change, without saving anything. */
export async function planPrices(rows: PriceRow[], session?: ClientSession) {
  const ids = rows.flatMap((r) => ("id" in r.key ? [r.key.id] : [])), skus = rows.flatMap((r) => ("sku" in r.key ? [r.key.sku] : [])), found = await products().find({ $or: [{ _id: { $in: ids } }, { sku: { $in: skus } }] }, { projection: { name: 1, sku: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, version: 1 }, session }).toArray(), changes: Change[] = [], errors: string[] = []; let same = 0;
  for (const r of rows) { const k = r.key, p = found.find((x) => ("id" in k ? x._id === k.id : x.sku === k.sku)); if (!p) { errors.push(`Row ${r.line}: no product with ${"id" in k ? `ID ${k.id}` : `part number ${k.sku}`}`); continue; }
    const from = { priceFils: p.priceFils, wasFils: p.wasFils, inStock: p.inStock }, to = { priceFils: r.priceFils === undefined ? p.priceFils : r.priceFils, wasFils: r.wasFils === undefined ? p.wasFils : r.wasFils, inStock: p.trackStock ? p.inStock : r.inStock ?? p.inStock }; /* tracked: quantity governs, file cannot flip it */ if (to.priceFils === null) to.wasFils = null; if (to.wasFils !== null && to.priceFils !== null && to.wasFils <= to.priceFils) { if (r.wasFils) { errors.push(`Row ${r.line}: the old price must be higher than the price`); continue; } to.wasFils = null; }
    if (JSON.stringify(from) === JSON.stringify(to)) same++; else changes.push({ id: p._id, name: p.name, version: p.version, from, to }); }
  return { changes, errors, same };
}
/* A price from a file is a manual price: flag it as an override so a costed product is not
   silently repriced back to cost + profit next time it is opened and saved. */
export async function applyPrices(changes: Change[]) { if (!changes.length) return 0; const r = await products().bulkWrite(changes.map((c) => ({ updateOne: { filter: { _id: c.id, version: c.version }, update: { $set: { ...c.to, ...(c.from.priceFils !== c.to.priceFils && { priceOverride: true }), updatedAt: new Date() }, $addToSet: { edited: "priceFils" }, $inc: { version: 1 } } } }))); return r.modifiedCount; }
export const recentMedia = () => col<{ _id: string; alt: string; by: string; at: Date }>("media");
