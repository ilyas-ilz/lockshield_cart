/** Pure parsing for shop/category filter URLs. Legacy single `brand=` and `stock=1`
    keep working; new links use repeated `brand=` (or comma list) and `avail=in|request`. */
export type Availability = "in" | "request" | "";
export type FacetBrand = { slug: string; name: string; count: number };
export type Facets = {
  brands: FacetBrand[];
  price: { minFils: number; maxFils: number } | null;
  availability: { inStock: number; request: number };
};
const clean = (v: string) => v.trim().toLowerCase().slice(0, 100);
export function parseBrands(values: (string | string[] | undefined)[]): string[] {
  const out: string[] = [];
  for (const v of values) for (const part of (Array.isArray(v) ? v : v ? [v] : []))
    for (const slug of part.split(",")) { const s = clean(slug); if (s && !out.includes(s)) out.push(s); }
  return out.slice(0, 24);
}
export function parseAvailability(avail: string | undefined, stock: string | undefined): Availability {
  if (avail === "in" || avail === "request") return avail;
  return stock === "1" ? "in" : "";
}
/** Both availability boxes ticked means "either", so no filter is sent. */
export const availabilityParam = (inStock: boolean, request: boolean): Availability =>
  inStock === request ? "" : inStock ? "in" : "request";
export const parseView = (v: string | null | undefined): "grid" | "list" => (v === "list" ? "list" : "grid");
/** Slider bounds in whole AED, padded outward so real prices are never clipped. */
export function priceBounds(f: Facets["price"]): { min: number; max: number } | null {
  if (!f || f.maxFils <= 0) return null;
  const min = Math.max(0, Math.floor(f.minFils / 100)), max = Math.ceil(f.maxFils / 100);
  return { min, max: Math.max(max, min + 1) };
}
export const clampPrice = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v) || lo));
