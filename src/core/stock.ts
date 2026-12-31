/** Stock quantity rules, pure so they can be unit-tested.
    Legacy products (trackStock missing/false) keep the old inStock checkbox behaviour.
    Tracked products derive availability from stockQty; inStock is kept in sync on write
    so existing filters/facets keep working. */
export type StockLike = { inStock: boolean; trackStock?: boolean; stockQty?: number | null; lowStockAt?: number | null; showStockQty?: boolean | null };
export type StockDefaults = { showStockQty?: boolean; lowStockAt?: number };
export const DEFAULT_LOW_STOCK_AT = 5;
export const isTracked = (p: StockLike) => p.trackStock === true && typeof p.stockQty === "number";
export const lowAt = (p: StockLike, d: StockDefaults = {}) => Math.max(0, Math.floor(p.lowStockAt ?? d.lowStockAt ?? DEFAULT_LOW_STOCK_AT));
export const showQty = (p: StockLike, d: StockDefaults = {}) => p.showStockQty ?? d.showStockQty ?? false;
export type StockState = "in" | "low" | "out" | "untracked-in" | "untracked-out";
export function stockState(p: StockLike, d: StockDefaults = {}): StockState {
  if (!isTracked(p)) return p.inStock ? "untracked-in" : "untracked-out";
  const q = p.stockQty!;
  if (q <= 0) return "out";
  return q <= lowAt(p, d) ? "low" : "in";
}
export const isAvailable = (p: StockLike) => isTracked(p) ? p.stockQty! > 0 : p.inStock;
/** Customer-facing label. Exact quantity only when the product allows showing it. */
export function stockLabel(p: StockLike, d: StockDefaults = {}): string {
  const st = stockState(p, d);
  if (st === "out" || st === "untracked-out") return "Available on Request";
  if (st === "low") return showQty(p, d) ? `Only ${p.stockQty} available` : "Low stock";
  return "In Stock";
}
/** Most a customer may put in the cart; null = no quantity limit (untracked). */
export const maxQty = (p: StockLike): number | null => isTracked(p) ? Math.max(0, p.stockQty!) : null;
/** Admin refill state: only tracked products can be low/out for refill purposes. */
export const refillState = (p: StockLike, d: StockDefaults = {}): "ok" | "low" | "out" | "untracked" => {
  const st = stockState(p, d);
  return st === "low" ? "low" : st === "out" ? "out" : st === "in" ? "ok" : "untracked";
};
/** Aggregate order lines per product, skipping custom (productId null) lines. */
export function lineQuantities(lines: { productId: number | null; qty: number }[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const l of lines) if (l.productId !== null && l.qty > 0) m.set(l.productId, (m.get(l.productId) ?? 0) + l.qty);
  return m;
}
/** Difference new-old per product when order lines are edited (positive = need more stock). */
export function lineDiff(oldLines: { productId: number | null; qty: number }[], newLines: { productId: number | null; qty: number }[]): Map<number, number> {
  const a = lineQuantities(oldLines), b = lineQuantities(newLines), out = new Map<number, number>();
  for (const id of new Set([...a.keys(), ...b.keys()])) { const d = (b.get(id) ?? 0) - (a.get(id) ?? 0); if (d !== 0) out.set(id, d); }
  return out;
}
/** Idempotency keys for stock movements. Each reserve/release cycle gets the next number,
    so cancel -> restock -> un-cancel -> reserve again never collides or double-counts. */
export const movementKey = (kind: "reserve" | "release", orderId: string, productId: number, cycle: number) => `${kind}:${orderId}:${productId}:${cycle}`;
export function nextCycle(existingKeys: string[], kind: "reserve" | "release", orderId: string, productId: number): number {
  const prefix = `${kind}:${orderId}:${productId}:`;
  return existingKeys.filter((k) => k.startsWith(prefix)).length;
}
/** What an order still holds of each product, from its own movement rows (taken is negative). Everything an order takes or gives back goes through this number, so an edit, a cancel and a reopen can never disagree. */
export function heldBy(rows: { productId: number; delta: number }[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of rows) m.set(r.productId, (m.get(r.productId) ?? 0) - r.delta);
  return m;
}
export const validQty = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 1_000_000;
