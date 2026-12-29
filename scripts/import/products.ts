import { decode } from "he";
import { toProduct, type WooProduct } from "@/core/import-product";
import { slugify } from "@/core/slug";
import { cleanHtml, text } from "@/core/html";
import { brands, categories, products, refreshCounts, tags } from "@/server/repos/catalog";
import { col } from "@/server/db";
import { raw, rawProducts, sitePath } from "./raw";

/** Repeatable: matches by WooCommerce ID and leaves every field staff have edited alone. */
export async function importCatalogue() {
  const woo = rawProducts() as (WooProduct & { tags?: { name: string; slug: string }[] })[];
  const cats = raw<any[]>("categories"), brandRows = [...raw<any[]>("brands"), ...raw<any[]>("brands2")].filter((b, i, l) => l.findIndex((x) => x.id === b.id) === i);
  const now = new Date();
  await categories().bulkWrite(cats.map((c) => { const path = sitePath(c.permalink).replace(/^product-category\//, ""); return { updateOne: { filter: { _id: c.id }, update: { $set: { slug: decodeURIComponent(c.slug), path, name: decode(c.name), parentId: c.parent }, $setOnInsert: { count: 0, imageKey: null, intro: text(c.description).slice(0, 400), bodyHtml: cleanHtml(c.description), faqs: [], seo: {}, updatedAt: now } }, upsert: true } }; }));
  await brands().bulkWrite(brandRows.map((b) => { const path = sitePath(b.permalink).replace(/^brand\//, ""); return { updateOne: { filter: { _id: b.id }, update: { $set: { slug: decodeURIComponent(b.slug), path, name: decode(b.name) }, $setOnInsert: { count: 0, seo: {}, updatedAt: now } }, upsert: true } }; }));
  const names = brandRows.map((b) => decode(b.name) as string), slugOf = new Map(brandRows.map((b) => [decode(b.name), decodeURIComponent(b.slug)]));
  const have = new Map((await products().find({}, { projection: { edited: 1 } }).toArray()).map((p) => [p._id, p.edited ?? []])), skus = new Set<string>(), report: string[] = ["id,slug,issue"];
  const nameSeen = new Map<string, string>();
  const ops = woo.map((w, i) => {
    const p = toProduct(w, names);
    if (p.sku && skus.has(p.sku)) { report.push(`${p._id},${p.slug},duplicate SKU ${p.sku}`); p.sku = null; }
    if (p.sku) skus.add(p.sku);
    const issues = [!p.sourceImages.length && "no image", p.brandGuessed && `brand guessed as ${p.brand}`, !p.brand && "no brand", p.priceFils === null && "no price", !p.sku && "no SKU", !p.categoryIds.length && "no category", nameSeen.has(p.name) && `same name as ${nameSeen.get(p.name)}`].filter(Boolean);
    nameSeen.set(p.name, p.slug); for (const x of issues) report.push(`${p._id},${p.slug},${x}`);
    const fields: Record<string, unknown> = { ...p, brandSlug: p.brand ? slugOf.get(p.brand) ?? slugify(p.brand) : null, tagSlugs: (w.tags ?? []).map((t) => decodeURIComponent(t.slug)) };
    delete fields._id;
    for (const e of have.get(p._id) ?? []) delete fields[e];
    return { updateOne: { filter: { _id: p._id }, update: { $set: fields, $setOnInsert: { images: [], sort: i + 1, hidden: false, seo: {}, edited: [], version: 1, updatedAt: now } }, upsert: true } };
  });
  const r = await products().bulkWrite(ops as any, { ordered: false });
  const by = new Map<string, { name: string; slugs: string[] }>();
  for (const w of woo) for (const t of w.tags ?? []) { const s = decodeURIComponent(t.slug), e = by.get(s) ?? { name: decode(t.name), slugs: [] }; e.slugs.push(sitePath(w.permalink).split("/")[1]!); by.set(s, e); }
  if (by.size) await tags().bulkWrite([...by].map(([s, t]) => ({ updateOne: { filter: { _id: s }, update: { $set: { name: t.name, count: t.slugs.length, onlyProduct: t.slugs.length === 1 ? t.slugs[0]! : null } }, upsert: true } })));
  await refreshCounts();
  await col("importRuns").insertOne({ at: now, products: woo.length } as any);
  return { products: woo.length, added: r.upsertedCount, changed: r.modifiedCount, categories: cats.length, brands: brandRows.length, tags: by.size, report };
}
