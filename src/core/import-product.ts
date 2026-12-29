import sanitizeHtml from "sanitize-html";
import { decode } from "he";
import { searchTerms } from "./search-terms";
export type WooProduct = { id: number; name: string; permalink: string; sku: string; description: string; short_description: string; prices: { price: string; regular_price: string }; images: { src: string; alt: string }[]; categories: { id: number; name: string }[]; brands?: { id: number; name: string }[]; is_in_stock: boolean };
const clean = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: ["p", "h2", "h3", "ul", "ol", "li", "strong", "em", "b", "br", "sup", "sub", "dl", "dt", "dd", "table", "thead", "tbody", "tr", "th", "td", "a"],
    allowedAttributes: { a: ["href"] }, allowedSchemes: ["https", "mailto", "tel"],
  }).replace(/(?:<p>(?:\s|&nbsp;|\u00a0)*<\/p>)/g, "").trim();
export function toProduct(w: WooProduct, knownBrands: string[]) {
  const name = decode(w.name).replace(/\s+/g, " ").trim();
  const guess = [...knownBrands].sort((a, b) => b.length - a.length).find((b) => name.toLowerCase().startsWith(b.toLowerCase() + " ")) ?? null;
  const listed = w.brands?.[0] ? decode(w.brands[0].name) : null;
  const fils = Number(w.prices.price), regular = Number(w.prices.regular_price);
  return {
    _id: w.id, slug: decodeURIComponent(new URL(w.permalink).pathname.split("/")[2]!), name, sku: w.sku.trim() || null,
    brand: listed ?? guess, brandGuessed: !listed && !!guess,
    priceFils: fils > 0 ? fils : null, wasFils: fils > 0 && regular > fils ? regular : null, inStock: w.is_in_stock,
    descriptionHtml: clean(w.description), summaryHtml: clean(w.short_description),
    categoryIds: w.categories.map((c) => c.id), sourceImages: w.images.map((i) => ({ src: i.src, alt: i.alt || name })),
    terms: searchTerms(name, w.sku, listed ?? guess),
  };
}
