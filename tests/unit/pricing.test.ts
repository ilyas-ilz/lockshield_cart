import { describe, expect, it } from "vitest";
import { invoiceTotals } from "@/core/invoice";
import { breakdown, effectiveVat, sellingFromCost, validCostFils, validMarginBps, validVatBps, vatNote } from "@/core/pricing";
import { orderTotals } from "@/core/totals";
const shop = { vatBps: 500, pricesIncludeVat: false, freeDeliveryFromFils: 100000, deliveryFils: 3000 };
describe("profit on cost", () => {
  it("25% on cost is markup, not margin", () => { expect(sellingFromCost(10000, 2500)).toBe(12500); expect(sellingFromCost(208000, 2500)).toBe(260000); });
  it("rounds to the nearest fil", () => { expect(sellingFromCost(3333, 2500)).toBe(4166); expect(sellingFromCost(1, 2500)).toBe(1); expect(sellingFromCost(0, 2500)).toBe(0); });
  it("validates ranges", () => { expect(validCostFils(0)).toBe(true); expect(validCostFils(-1)).toBe(false); expect(validMarginBps(0)).toBe(true); expect(validMarginBps(100000)).toBe(true); expect(validMarginBps(100001)).toBe(false); expect(validVatBps(10000)).toBe(true); expect(validVatBps(10001)).toBe(false); });
});
describe("effective VAT", () => {
  it("inherits the shop default when unset", () => expect(effectiveVat({}, shop)).toEqual({ vatBps: 500, pricesIncludeVat: false }));
  it("overrides one field at a time", () => { expect(effectiveVat({ vatBpsOverride: 0 }, shop)).toEqual({ vatBps: 0, pricesIncludeVat: false }); expect(effectiveVat({ pricesIncludeVatOverride: true }, shop)).toEqual({ vatBps: 500, pricesIncludeVat: true }); expect(effectiveVat({ vatBpsOverride: null, pricesIncludeVatOverride: null }, shop)).toEqual({ vatBps: 500, pricesIncludeVat: false }); });
  it("splits added and included VAT", () => { expect(breakdown(260000, shop)).toEqual({ netFils: 260000, vatFils: 13000, grossFils: 273000 }); expect(breakdown(105000, { vatBps: 500, pricesIncludeVat: true })).toEqual({ netFils: 100000, vatFils: 5000, grossFils: 105000 }); expect(vatNote(shop)).toBe("+ VAT 5%"); });
});
describe("mixed VAT totals", () => {
  /* AED 2,600 + 5% VAT, AED 1,050 with 5% VAT inside, AED 500 at 0% VAT, delivery free over AED 1,000. */
  const lines = [
    { productId: 1, qty: 1, unitFils: 260000, vatBps: 500, pricesIncludeVat: false },
    { productId: 2, qty: 1, unitFils: 105000, vatBps: 500, pricesIncludeVat: true },
    { productId: 3, qty: 2, unitFils: 25000, vatBps: 0, pricesIncludeVat: false },
  ];
  it("cart/order: per-line VAT sums to the total", () => expect(orderTotals(lines, shop)).toEqual({ goodsFils: 415000, deliveryFils: 0, netFils: 410000, vatFils: 18000, totalFils: 428000, needsQuote: false, vatBps: 500, pricesIncludeVat: false }));
  it("invoice/quote rows agree with the cart", () => { const t = invoiceTotals(lines, 500, false); expect([t.netFils, t.vatFils, t.totalFils]).toEqual([410000, 18000, 428000]); expect(t.rows.map((r) => r.vatFils)).toEqual([13000, 5000, 0]); });
  it("delivery is taxed at the shop default", () => { const t = orderTotals([{ productId: 1, qty: 1, unitFils: 10000, vatBps: 0, pricesIncludeVat: false }], shop); expect(t).toMatchObject({ goodsFils: 10000, deliveryFils: 3000, netFils: 13000, vatFils: 150, totalFils: 13150 }); });
  it("lines without a VAT snapshot use the shop default", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: 100000 }], shop)).toMatchObject({ vatFils: 5000, totalFils: 105000 }));
  it("per-line rounding: two 1-fil lines at 50% VAT", () => { const t = invoiceTotals([{ qty: 1, unitFils: 1, vatBps: 5000, pricesIncludeVat: false }, { qty: 1, unitFils: 1, vatBps: 5000, pricesIncludeVat: false }], 500, false); expect(t.vatFils).toBe(2); expect(t.rows.reduce((s, r) => s + r.vatFils, 0)).toBe(t.vatFils); });
});
