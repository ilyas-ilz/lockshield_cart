/**
 * Pricing maths. All money is integer fils; rates are basis points (500 = 5%).
 *
 * VAT rounding is PER LINE: each line's VAT is rounded to the nearest fil
 * (half up, via Math.round on a non-negative amount), then line VATs are
 * summed. A document total therefore always equals the sum of its lines,
 * which is what makes mixed VAT rates / mixed included-and-added lines add
 * up. This can differ by a fil or two from rounding VAT once on a whole
 * document; that is deliberate and documented here.
 *
 * Profit is a MARKUP ON COST, not a margin on the selling price:
 * selling = cost x (1 + marginBps/10000), rounded to the nearest fil.
 * 25% on cost therefore means cost AED 100 -> selling AED 125, profit AED 25
 * (which is 20% of the selling price). Labels must say "profit on cost".
 */
export type Vat = { vatBps: number; pricesIncludeVat: boolean };
/** Per-product VAT override. null/undefined on either field means "use the shop default". */
export type VatOverride = { vatBpsOverride?: number | null; pricesIncludeVatOverride?: boolean | null };
export const DEFAULT_MARGIN_BPS = 2500; // 25% profit on cost
export const MAX_MARGIN_BPS = 100000; // 1000%
export const MAX_VAT_BPS = 10000; // 100%
/** The VAT that actually applies to a product: its override where set, else the shop default. */
export const effectiveVat = (p: VatOverride, d: Vat): Vat => ({ vatBps: p.vatBpsOverride ?? d.vatBps, pricesIncludeVat: p.pricesIncludeVatOverride ?? d.pricesIncludeVat });
/** VAT inside or on top of one amount, in fils. `baseFils` is the amount as listed for that line. */
export const vatOf = (baseFils: number, v: Vat): number => v.vatBps <= 0 || baseFils === 0 ? 0 : Math.round((baseFils * v.vatBps) / (v.pricesIncludeVat ? 10000 + v.vatBps : 10000));
/** Split one listed amount into before-VAT, VAT and with-VAT. net + vat = gross, always. */
export function breakdown(baseFils: number, v: Vat) { const vatFils = vatOf(baseFils, v), netFils = v.pricesIncludeVat ? baseFils - vatFils : baseFils; return { netFils, vatFils, grossFils: netFils + vatFils }; }
/** Selling price from cost and profit-on-cost, rounded to the nearest fil (exact fils, no rounding to whole dirhams). */
export const sellingFromCost = (costFils: number, marginBps: number): number => Math.round((costFils * (10000 + marginBps)) / 10000);
export const validMarginBps = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_MARGIN_BPS;
export const validVatBps = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= MAX_VAT_BPS;
export const validCostFils = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;
/** 500 -> "5", 550 -> "5.5", 525 -> "5.25". For labels like `VAT 5%`. */
export const pct = (bps: number): string => String(Math.round(bps) / 100);
/** Short customer wording for one listed price, e.g. "+ VAT 5%" or "VAT 5% included". */
export const vatNote = (v: Vat): string => v.vatBps <= 0 ? "No VAT" : v.pricesIncludeVat ? `VAT ${pct(v.vatBps)}% included` : `+ VAT ${pct(v.vatBps)}%`;
