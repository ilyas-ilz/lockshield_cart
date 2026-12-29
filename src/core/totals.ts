import { breakdown, type Vat } from "./pricing";
/** A line may carry its own VAT (snapshotted from the product); without one the shop default in PriceRules applies. */
export type CartLine = { productId: number; qty: number; unitFils: number | null; vatBps?: number | null; pricesIncludeVat?: boolean | null };
export type PriceRules = { vatBps: number; pricesIncludeVat: boolean; freeDeliveryFromFils: number; deliveryFils: number };
/**
 * All money is integer fils. Lines without a price are quoted later and never counted as zero.
 * VAT is worked out PER LINE (see pricing.ts), so lines with different rates, and lines whose
 * price already includes VAT next to lines where VAT is added on top, each contribute their own
 * VAT and the total is exactly the sum of the lines. Delivery is one more line at the shop
 * default VAT. `goodsFils` stays the sum of listed unit prices x qty (the free-delivery test
 * uses it, as before); `netFils` is the before-VAT amount of goods plus delivery.
 */
export function orderTotals(lines: CartLine[], r: PriceRules) {
  const priced = lines.filter((l) => l.unitFils !== null);
  const needsQuote = priced.length !== lines.length;
  const goods = priced.reduce((s, l) => s + l.unitFils! * l.qty, 0);
  const delivery = needsQuote ? null : goods >= r.freeDeliveryFromFils ? 0 : r.deliveryFils;
  const parts = priced.map((l) => breakdown(l.unitFils! * l.qty, { vatBps: l.vatBps ?? r.vatBps, pricesIncludeVat: l.pricesIncludeVat ?? r.pricesIncludeVat }));
  if (delivery) parts.push(breakdown(delivery, r));
  const netFils = parts.reduce((s, p) => s + p.netFils, 0), vatFils = parts.reduce((s, p) => s + p.vatFils, 0);
  return { goodsFils: goods, deliveryFils: delivery, netFils, vatFils, totalFils: netFils + vatFils, needsQuote, vatBps: r.vatBps, pricesIncludeVat: r.pricesIncludeVat };
}
export type { Vat };
