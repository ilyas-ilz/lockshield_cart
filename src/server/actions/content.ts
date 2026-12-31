"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { cleanHtml, siteHref } from "@/core/html";
import { toFils } from "@/core/money";
import { DEFAULT_MARGIN_BPS, sellingFromCost } from "@/core/pricing";
import { readPrices } from "@/core/prices-csv";
import { bare, RESERVED } from "@/core/redirects";
import { slugify } from "@/core/slug";
import { movePlan } from "@/core/categories-admin";
import { MAX_PRODUCT_PHOTOS } from "@/core/media-url";
import { putImage } from "../media";
import { categories, products, refreshCounts } from "../repos/catalog";
import { addRedirect, addressTaken, articles, freeAddress, redirects } from "../repos/content";
import { createPage, dropDraft, publishPage, restore, saveDraft, unpublish } from "../repos/pages";
import { readSettings } from "../repos/orders";
import { addProduct, applyPrices, planPrices, recentMedia, saveProduct, type Change } from "../repos/products-admin";
import { setStockQty } from "../repos/stock";
import { inTransaction } from "../db";
import { act, audit, requireRole, sayable, type Result, type Staff } from "../staff";
import type { Image, Seo } from "../types";
import { looksLike } from "../upload";
type P = Result | null;
const C = ["catalogue"] as const, num = (v: number) => z.number({ error: "Reload the page and try again" }).int().parse(v), need = () => requireRole(...C);
const fail = (e: unknown, name = "") => { if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Please check the form"; if (sayable(e)) return e.message; console.error(name, e); return "Something went wrong. Please try again."; };

/** The browser makes large photos smaller first, so uploads stay under the server limit. */
export async function uploadImage(f: FormData): Promise<{ image: Image } | { error: string }> {
  try { const s = await need(), file = f.get("file"), alt = String(f.get("alt") ?? "").trim().slice(0, 200); if (!(file instanceof File) || !file.size) throw new Error("Choose a picture"); if (file.size > 4 * 1024 * 1024) throw new Error("This picture is too large"); const b = Buffer.from(await file.arrayBuffer()); if (!["jpg", "png", "webp"].some((x) => looksLike(x, b))) throw new Error("Use a JPG, PNG or WebP picture");
    const image = await putImage(b, alt).catch(() => { throw new Error("This picture could not be read. Try another file."); }); await recentMedia().updateOne({ _id: image.key }, { $set: { alt, by: s.name, at: new Date() } }, { upsert: true }); return { image }; } catch (e) { return { error: fail(e, "upload") }; }
}
/** Pictures to pick from: the newest uploads, or photos of products that match the words. */
export async function findPictures(q: string): Promise<{ key: string; alt: string }[]> {
  await need(); const words = String(q ?? "").trim().slice(0, 80); if (words.length < 2) return (await recentMedia().find().sort({ at: -1 }).limit(24).toArray()).map((m) => ({ key: m._id, alt: m.alt })); const { searchFilter } = await import("@/core/search-terms");
  return (await products().find({ ...searchFilter(words), "images.0": { $exists: true } } as any, { projection: { images: { $slice: 1 } } }).sort({ sort: 1 }).limit(24).toArray()).map((p) => ({ key: p.images[0]!.key, alt: p.images[0]!.alt }));
}
export async function productNames(ids: number[]) { await need(); return (await products().find({ _id: { $in: (Array.isArray(ids) ? ids : []).slice(0, 20).map(Number) } }, { projection: { name: 1 } }).toArray()).map((p) => ({ id: p._id, name: p.name })); }

type Saved = { ok: true; version: number; msg: string } | { ok: false; error: string };
const slugOf = (s: string) => z.string().regex(/^[a-z0-9-]+(\/[a-z0-9-]+)*$/, "Page not found").parse(s);
const pageDo = async (work: (s: Staff) => Promise<{ version: number; msg: string }>): Promise<Saved> => { try { return { ok: true, ...(await work(await need())) }; } catch (e) { return { ok: false, error: fail(e, "page") }; } };
export const savePage = async (slug: string, version: number, d: { title: string; seo: Seo; sections: unknown }) => pageDo(async (s) => ({ version: (await saveDraft(slugOf(slug), z.number().int().parse(version), d, s.name)).version, msg: "Draft saved" }));
export const publish = async (slug: string, version: number) => pageDo(async (s) => { const v = await publishPage(slugOf(slug), num(version), s.name); updateTag(`page:${slug}`); updateTag("pages"); await audit(s, "Published page", slug); return { version: v, msg: "Published. Visitors see it now." }; });
export const discardDraft = async (slug: string, version: number, _: P) => act([...C], async (s) => { await dropDraft(slugOf(slug), num(version)); await audit(s, "Removed page draft", slug); return "Draft removed"; });
export const restorePage = async (slug: string, version: number, id: string, _: P) => act([...C], async (s) => { await restore(slugOf(slug), num(version), String(id), s.name); await audit(s, "Restored page version", slug, { id }); return { msg: "Old version is now the draft. Check it, then publish.", href: `/admin/pages/edit/${slug}/` }; });
export const takeOffline = async (slug: string, version: number, _: P) => act([...C], async (s) => { await unpublish(slugOf(slug), num(version)); updateTag(`page:${slug}`); updateTag("pages"); await audit(s, "Took page offline", slug); return "The page is offline and kept as a draft"; });
export const newPage = async (_: P, f: FormData) => act([...C], async (s) => { const title = z.string().trim().min(2, "Enter a name").max(100).parse(f.get("title")), slug = slugify(String(f.get("slug") || title)); await createPage(slug, title, s.name); await audit(s, "Created page", slug); return { msg: "Page created", href: `/admin/pages/edit/${slug}/` }; });

const J = (f: FormData, k: string) => { try { return JSON.parse(String(f.get(k) ?? "null")); } catch { return null; } };
const Html = z.string().max(120_000).transform((h) => cleanHtml(h)), Seo_ = (f: FormData) => ({ title: String(f.get("seoTitle") ?? "").trim().slice(0, 120), description: String(f.get("seoDescription") ?? "").trim().slice(0, 320) });
/* Hard cap 60 here; the product limit (MAX_PRODUCT_PHOTOS) is checked in editProduct so a
   legacy product already over it can still be saved after removing photos, just not grown. */
const Pics = z.array(z.object({ key: z.string().regex(/^public\/img\/[a-z0-9-]+$/), alt: z.string().trim().max(200).default(""), w: z.number().int().min(0).default(0), h: z.number().int().min(0).default(0) })).max(60, "Too many photos"), One = Pics.element.nullable();
const Faqs = z.array(z.object({ q: z.string().trim().min(3, "Write the question").max(200), a: z.string().trim().min(3, "Write the answer").max(1200) })).max(20);
/** Some old addresses hold unusual characters. They stay as they are unless someone types a new one. */
const keepSlug = (v: FormDataEntryValue | null, name: string) => { const s = String(v ?? "").trim(); return s ? (/^[^\s/?#]+$/.test(s) && s === s.toLowerCase() ? s : slugify(s)) : slugify(name); };
const money = (f: FormData, k: string, l: string) => { const t = String(f.get(k) ?? "").trim(); if (!t) return null; const v = toFils(t); if (!v) throw new Error(`${l}: enter an amount such as 185 or 185.50`); return v; };
/* Cost may be exactly zero, unlike a selling price. Empty means no cost recorded. */
const costOf = (f: FormData) => { const t = String(f.get("cost") ?? "").trim(); if (!t) return null; const v = toFils(t); if (v === null) throw new Error("Cost: enter an amount such as 185 or 185.50, or leave it empty"); return v; };
const percentBps = (f: FormData, k: string, l: string, max: number) => { const t = String(f.get(k) ?? "").trim(); if (!t) return null; const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`${l} must be between 0% and ${max}%`); return Math.round(n * 100); };
export const editProduct = async (id: number | null, version: number, _: P, f: FormData) => act([...C], async (s) => {
  if (id !== null) { num(id); num(version); } const name = z.string().trim().min(3, "Enter the product name").max(200).parse(f.get("name"));
  /* Cost + profit-on-cost decide the selling price, unless staff ticked the manual override
     (then the typed price wins) or no cost is recorded (then the typed price is kept exactly
     as before, so existing products are never repriced by opening and saving them). */
  const costFils = costOf(f), shop = await readSettings(), marginBps = costFils === null ? null : percentBps(f, "margin", "Profit on cost", 1000) ?? shop.defaultMarginBps ?? DEFAULT_MARGIN_BPS, priceOverride = costFils !== null && f.get("priceOverride") === "on", priceFils = costFils !== null && !priceOverride ? sellingFromCost(costFils, marginBps!) || null : money(f, "price", "Price");
  const vatIn = String(f.get("vatIn") ?? "default"); if (!["default", "yes", "no"].includes(vatIn)) throw new Error("Choose how VAT works for this product");
  const trackStock = f.get("trackStock") === "on", qtyOf = (k: string, l: string) => { const t = String(f.get(k) ?? "").trim(); if (!t) return null; const n = Number(t); if (!Number.isInteger(n) || n < 0 || n > 1_000_000) throw new Error(`${l} must be a whole number, 0 or more`); return n; };
  const stockQty = trackStock ? qtyOf("stockQty", "Quantity on hand") ?? 0 : null, lowStockAt = qtyOf("lowStockAt", "Low stock alert"), showStockQty = f.get("showStockQty") === "default" || f.get("showStockQty") === null ? null : f.get("showStockQty") === "yes" || f.get("showStockQty") === "on";
  const rawImages = J(f, "images") ?? [];
  if (Array.isArray(rawImages) && rawImages.length > MAX_PRODUCT_PHOTOS) { const oldCount = id === null ? 0 : (await products().findOne({ _id: id }, { projection: { images: 1 } }))?.images.length ?? 0; if (rawImages.length > oldCount) throw new Error(`Use at most ${MAX_PRODUCT_PHOTOS} photos`); } /* legacy over-limit products may keep/remove, never grow */
  const d = { name, slug: keepSlug(f.get("slug"), name), sku: String(f.get("sku") ?? "").trim().slice(0, 80) || null, brand: String(f.get("brand") ?? "").trim().slice(0, 60) || null, priceFils, wasFils: money(f, "was", "Old price"), costFils, marginBps, priceOverride, vatBpsOverride: percentBps(f, "vatRate", "VAT for this product", 100), pricesIncludeVatOverride: vatIn === "default" ? null : vatIn === "yes", inStock: trackStock ? (stockQty ?? 0) > 0 : f.get("inStock") === "on", trackStock, stockQty, lowStockAt, showStockQty, hidden: f.get("live") !== "on", summaryHtml: Html.parse(f.get("summary") ?? ""), descriptionHtml: Html.parse(f.get("description") ?? ""), categoryIds: [...new Set(z.array(z.coerce.number().int()).max(300).parse(f.getAll("cat")))], images: Pics.parse(rawImages).map((i) => ({ ...i, alt: i.alt || name })), seo: Seo_(f) };
  let pid = id; if (id === null) { pid = await addProduct(d); } else { const old = await saveProduct(id, version, d, s.name, f.has("stockWas") ? qtyOf("stockWas", "Quantity") : undefined); updateTag(`product:${old.slug}`); await audit(s, "Changed product", name, Object.fromEntries((Object.keys(d) as (keyof typeof d)[]).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(old[k])).map((k) => [k, /Html|images|costFils|marginBps/.test(k) ? "changed" : { from: old[k], to: d[k] }]))); } /* cost/profit changes are audited without copying the values into the log */
  if (id === null) await audit(s, "Added product", name); await refreshCounts(); for (const t of [`product:${d.slug}`, "products", "categories", "brands", "redirects"]) updateTag(t); return id === null ? { msg: "Product added", href: `/admin/products/${pid}/` } : "Product saved"; });
export type PricePlan = { changes: Change[]; errors: string[]; same: number };
export async function previewPrices(text: string): Promise<PricePlan | { error: string }> { try { await need(); const r = readPrices(z.string().max(2_000_000, "This file is too large").parse(text)), p = await planPrices(r.rows); return { ...p, errors: [...r.errors, ...p.errors] }; } catch (e) { return { error: fail(e, "prices") }; } }
/** Only touches products that still have the version shown in the preview. */
export async function confirmPrices(changes: Change[]): Promise<{ msg: string } | { error: string }> {
  try { const s = await need(), v = z.object({ priceFils: z.number().int().positive().nullable(), wasFils: z.number().int().positive().nullable(), inStock: z.boolean() }), l = z.array(z.object({ id: z.number().int(), name: z.string(), version: z.number().int(), from: v, to: v })).max(5000).parse(changes), n = await applyPrices(l); await audit(s, "Changed prices from a file", `${n} products`, l.slice(0, 40).map((c) => ({ id: c.id, ...c.to }))); updateTag("products"); return { msg: `${n} ${n === 1 ? "product" : "products"} updated${n < l.length ? `. ${l.length - n} were skipped because someone changed them meanwhile` : ""}` }; } catch (e) { return { error: fail(e, "prices") }; }
}
export const editCategory = async (id: number, _: P, f: FormData) => act([...C], async (s) => { const c = await categories().findOne({ _id: num(id) }); if (!c) throw new Error("Category not found"); const img = One.parse(J(f, "image")), d = { name: z.string().trim().min(2, "Enter a name").max(80).parse(f.get("name")), intro: String(f.get("intro") ?? "").trim().slice(0, 500), bodyHtml: Html.parse(f.get("body") ?? ""), faqs: Faqs.parse(J(f, "faqs") ?? []), imageKey: img?.key ?? null, seo: Seo_(f), updatedAt: new Date() }; await categories().updateOne({ _id: id }, { $set: d }); await audit(s, "Changed category", d.name); updateTag("categories"); return "Category saved"; });
export const addCategory = async (_: P, f: FormData) => act([...C], async (s) => {
  const name = z.string().trim().min(2, "Enter a name").max(80).parse(f.get("name")), parentId = z.coerce.number().int().parse(f.get("parent") || 0), parent = parentId ? await categories().findOne({ _id: parentId }) : null; if (parentId && !parent) throw new Error("Choose the parent again"); const slug = slugify(String(f.get("slug") || name)); if (!slug) throw new Error("Enter a URL slug with letters or numbers"); const path = parent ? `${parent.path}/${slug}` : slug; if (await categories().findOne({ path })) throw new Error("This category already exists at that address");
  const last = await categories().find().sort({ _id: -1 }).limit(1).next(), _id = Math.max(100_000, last?._id ?? 0) + 1; await categories().insertOne({ _id, slug, path, name, parentId, count: 0, imageKey: null, intro: "", bodyHtml: "", faqs: [], seo: {}, updatedAt: new Date() }); await freeAddress(`product-category/${path}`); await audit(s, "Added category", name, { path }); updateTag("categories"); updateTag("redirects"); return { msg: `Category “${name}” added`, href: `/admin/categories/?created=${_id}` }; });
/** Move under a new parent: descendant paths follow, every old address 301s to its new one. */
export const moveCategory = async (id: number, _: P, f: FormData) => act([...C], async (s) => {
  const parentId = z.coerce.number().int().parse(f.get("parent") || 0);
  const all = await categories().find({}, { projection: { parentId: 1, path: 1, slug: 1, name: 1, intro: 1, faqs: 1, count: 1 } }).toArray();
  const plan = movePlan(all.map((c) => ({ id: c._id, parentId: c.parentId, path: c.path, slug: c.slug, intro: !!c.intro?.trim(), answers: c.faqs.length, count: c.count })), num(id), parentId);
  if ("error" in plan) throw new Error(plan.error);
  const c = all.find((x) => x._id === id)!;
  await inTransaction(async (tx) => { for (const m of plan.moves) await categories().updateOne({ _id: m.id }, { $set: { path: m.to, ...(m.id === id && { parentId }), updatedAt: new Date() } }, { session: tx }); });
  for (const m of plan.moves) { await freeAddress(`product-category/${m.to}`); await addRedirect(`product-category/${m.from}`, `/product-category/${m.to}/`, s.name); }
  await audit(s, "Moved category", c.name, { from: plan.moves[0]!.from, to: plan.moves[0]!.to, moved: plan.moves.length });
  updateTag("categories"); updateTag("redirects"); return { msg: `“${c.name}” moved. Old addresses lead to the new ones.`, href: `/admin/categories/?created=${id}` }; });
export const removeCategory = async (id: number) => act([...C], async (s) => { const c = await categories().findOne({ _id: num(id) }); if (!c) throw new Error("Category not found"); if (await categories().findOne({ parentId: id })) throw new Error("Move or remove the categories inside it first"); if (await products().findOne({ categoryIds: id })) throw new Error("Move its products to another category first"); const parent = c.parentId ? await categories().findOne({ _id: c.parentId }) : null; await categories().deleteOne({ _id: id }); await addRedirect(`product-category/${c.path}`, parent ? `/product-category/${parent.path}/` : "/shop/", s.name); await audit(s, "Removed category", c.name, { path: c.path }); updateTag("categories"); updateTag("redirects"); return { msg: "Category removed. Its old address leads to the category above it.", href: "/admin/categories/" }; });
export const editArticle = async (id: string | null, _: P, f: FormData) => act([...C], async (s) => {
  if (id !== null && typeof id !== "string") throw new Error("Guide not found"); const old = id === null ? null : await articles().findOne({ _id: id }); if (id !== null && !old) throw new Error("Guide not found"); const title = z.string().trim().min(5, "Enter the title").max(160).parse(f.get("title")), slug = f.get("slug") === id ? id! : slugify(String(f.get("slug") || title)), now = new Date(); if (!slug || (await addressTaken(slug, id ?? undefined))) throw new Error("This web address is already used");
  const seen = String(f.get("seen") ?? ""); if (old && seen && new Date(old.modified).toISOString() !== seen) throw new Error("Someone else changed this guide. Reload to see their version.");
  const status = f.get("status") === "live" ? "live" as const : "draft" as const, html = Html.parse(f.get("html") ?? ""); if (status === "live" && html.length < 200) throw new Error("Write the guide before putting it online");
  const d = { title, excerpt: String(f.get("excerpt") ?? "").trim().slice(0, 400), html, image: One.parse(J(f, "image")), status, seo: Seo_(f), faqs: Faqs.parse(J(f, "faqs") ?? []), modified: now, date: old && (old.status === "live" || status === "draft") ? old.date : now, review: null };
  if (old && slug !== id) { await articles().insertOne({ _id: slug, ...d }); await articles().deleteOne({ _id: id! }); await freeAddress(slug); await addRedirect(id!, `/${slug}/`, s.name); } else await articles().updateOne({ _id: slug }, { $set: d }, { upsert: true }); if (!old) await freeAddress(slug);
  await audit(s, old ? "Changed guide" : "Added guide", title, { status }); for (const t of ["articles", `article:${slug}`, `article:${id ?? slug}`, "redirects"]) updateTag(t); return { msg: status === "live" ? "Saved. Visitors see it now." : "Saved as a draft", ...(slug !== id && { href: `/admin/articles/${slug}/` }) }; });
export const newRedirect = async (_: P, f: FormData) => act([...C], async (s) => { const from = z.string().trim().min(2, "Enter the old address").max(300).parse(f.get("from")), to = siteHref(z.string().trim().min(1, "Enter the new address").max(300).parse(f.get("to"))), key = bare(from), head = key.split("/")[0]!; if (["admin", "api", "media"].includes(head) || (RESERVED.has(key) && !key.startsWith("wp-"))) throw new Error("This address belongs to the website itself"); if (!key.includes("/") && (await addressTaken(key))) throw new Error("A live page uses this address"); await addRedirect(from, to, s.name); await audit(s, "Added an old link", key, { to }); updateTag("redirects"); return "Link saved. It works within a minute."; });
export const removeRedirect = async (id: string) => act([...C], async (s) => { const r = await redirects().findOneAndDelete({ _id: String(id) }); if (r) await audit(s, "Removed an old link", String(id), { to: r.to }); updateTag("redirects"); return "Link removed"; });

const movedNote = (n: number) => (n ? `. ${n} ${n === 1 ? "was" : "were"} left alone because an order changed the stock meanwhile. Check and enter ${n === 1 ? "it" : "them"} again` : "");
/** Stock sheet: bulk quantity save with a reason. Every change is a stock movement + audit entry. */
export async function saveStockSheet(rows: { id: number; qty: number; was?: number | null }[], reason: string): Promise<{ msg: string } | { error: string }> {
  try { const s = await need(), l = z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(0).max(1_000_000), was: z.number().int().nullable().optional() })).max(500).parse(rows);
    if (!l.length) return { msg: "Nothing changed" };
    const n = await inTransaction(async (tx) => { let ok = 0; for (const r of l) if (await setStockQty(r.id, r.qty, String(reason ?? "").slice(0, 200), s.name, "manual", tx, r.was)) ok++; return ok; });
    await audit(s, "Adjusted stock", `${n} products`, l.slice(0, 40)); updateTag("products");
    return { msg: `Stock saved for ${n} ${n === 1 ? "product" : "products"}${movedNote(l.length - n)}` }; } catch (e) { return { error: fail(e, "stock") }; }
}
export type StockImportRow = { line: number; id: number | null; sku: string; name: string; from: number | null; to: number };
/** CSV import preview: columns id (or sku/part number) and qty/quantity. Nothing saved here. */
export async function previewStockCsv(text: string): Promise<{ rows: StockImportRow[]; errors: string[] } | { error: string }> {
  try { await need(); const lines = z.string().max(2_000_000).parse(text).replace(/^\ufeff/, "").split(/\r?\n/).filter((x) => x.trim());
    if (lines.length < 2) return { rows: [], errors: ["The file needs a header row and at least one product row"] };
    const split = (x: string) => x.split(",").map((c) => c.trim().replace(/^"|"$/g, "").replace(/""/g, '"'));
    const head = split(lines[0]!).map((h) => h.toLowerCase()), idAt = head.findIndex((h) => h === "id"), skuAt = head.findIndex((h) => ["sku", "part number", "partnumber"].includes(h)), qtyAt = head.findIndex((h) => ["qty", "quantity", "stockqty", "quantity on hand", "new quantity"].includes(h));
    if ((idAt < 0 && skuAt < 0) || qtyAt < 0) return { rows: [], errors: ["The file needs the columns id (or part number) and qty. The Excel list to refill has them already."] };
    const rows: StockImportRow[] = [], errors: string[] = [], want: { line: number; id: number | null; sku: string; qty: number }[] = [];
    lines.slice(1, 2001).forEach((x, i) => { const c = split(x), qty = Number(c[qtyAt]); if (!Number.isInteger(qty) || qty < 0) { errors.push(`Row ${i + 2}: quantity must be a whole number, 0 or more`); return; } want.push({ line: i + 2, id: idAt >= 0 && c[idAt] ? Number(c[idAt]) || null : null, sku: skuAt >= 0 ? c[skuAt] ?? "" : "", qty }); });
    const found = await products().find({ $or: [{ _id: { $in: want.flatMap((w) => w.id ? [w.id] : []) } }, { sku: { $in: want.map((w) => w.sku).filter(Boolean) } }] }, { projection: { name: 1, sku: 1, stockQty: 1 } }).toArray();
    for (const w of want) { const p = found.find((x) => (w.id !== null && x._id === w.id) || (w.sku && x.sku === w.sku)); if (!p) { errors.push(`Row ${w.line}: no product with ${w.id ? `ID ${w.id}` : `part number ${w.sku}`}`); continue; } rows.push({ line: w.line, id: p._id, sku: p.sku ?? "", name: p.name, from: p.stockQty ?? null, to: w.qty }); }
    return { rows, errors }; } catch (e) { return { error: fail(e, "stockCsv") }; }
}
export async function confirmStockCsv(rows: StockImportRow[]): Promise<{ msg: string } | { error: string }> {
  try { const s = await need(), l = z.array(z.object({ id: z.number().int().positive(), from: z.number().int().nullable().optional(), to: z.number().int().min(0).max(1_000_000) })).max(2000).parse(rows);
    const n = await inTransaction(async (tx) => { let ok = 0; for (const r of l) if (await setStockQty(r.id, r.to, "Stock from a file", s.name, "import", tx, r.from)) ok++; return ok; });
    await audit(s, "Changed stock from a file", `${n} products`, l.slice(0, 40)); updateTag("products");
    return { msg: `Stock updated for ${n} ${n === 1 ? "product" : "products"}${movedNote(l.length - n)}` }; } catch (e) { return { error: fail(e, "stockCsv") }; }
}
