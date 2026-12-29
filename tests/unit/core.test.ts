import { existsSync, readFileSync } from "node:fs"; import { createHmac } from "node:crypto"; import { describe, expect, it } from "vitest";
import { toE164 } from "../../src/core/phone"; import { orderTotals } from "../../src/core/totals"; import { applyMessage, canReplyFreely, type ConversationState } from "../../src/core/conversation"; import { validMetaSignature } from "../../src/core/signature"; import { searchTerms, searchFilter } from "../../src/core/search-terms"; import { toProduct } from "../../src/core/import-product";
describe("phone", () => { it.each([["054 581 5314", "+971545815314"], ["+971 54 581 5314", "+971545815314"], ["00971545815314", "+971545815314"], ["545815314", "+971545815314"], ["+971 (0)4 570 3455", "+97145703455"], ["+44 20 7946 0958", "+442079460958"], ["05458", null], ["abc", null]])("%s", (a, b) => expect(toE164(a)).toBe(b)); });
describe("totals", () => {
  const r = { vatBps: 500, pricesIncludeVat: false, freeDeliveryFromFils: 100000, deliveryFils: 3000 };
  it("adds delivery and VAT", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: 60925 }], r)).toEqual({ goodsFils: 60925, deliveryFils: 3000, netFils: 63925, vatFils: 3196, totalFils: 67121, needsQuote: false, vatBps: 500, pricesIncludeVat: false }));
  it("is free from AED 1000", () => expect(orderTotals([{ productId: 1, qty: 2, unitFils: 50000 }], r).deliveryFils).toBe(0));
  it("extracts included VAT", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: 105000 }], { ...r, pricesIncludeVat: true })).toMatchObject({ vatFils: 5000, totalFils: 105000 }));
  it("flags unpriced lines", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: null }], r)).toMatchObject({ needsQuote: true, deliveryFils: null }));
});
describe("conversation", () => {
  const t = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m)); const e: ConversationState = { lastInboundAt: null, lastOutboundAt: null, waitingSince: null };
  it("waits from the first unanswered message", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(1) }), { direction: "in", at: t(9) }).waitingSince).toEqual(t(1)));
  it("clears on reply", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(1) }), { direction: "out", at: t(2) }).waitingSince).toBeNull());
  it("ignores a late, already answered message", () => expect(applyMessage(applyMessage(e, { direction: "out", at: t(5) }), { direction: "in", at: t(3) }).waitingSince).toBeNull());
  it("keeps waiting when a late older reply arrives", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(5) }), { direction: "out", at: t(3) }).waitingSince).toEqual(t(5)));
  it("closes the window at 24 hours", () => { const s = applyMessage(e, { direction: "in", at: t(0) }); expect(canReplyFreely(s, t(1439))).toBe(true); expect(canReplyFreely(s, t(1440))).toBe(false); });
});
describe("signature", () => { const h = "sha256=" + createHmac("sha256", "k").update("{}").digest("hex"); it("accepts valid only", () => { expect(validMetaSignature("{}", h, "k")).toBe(true); expect(validMetaSignature("{ }", h, "k")).toBe(false); expect(validMetaSignature("{}", null, "k")).toBe(false); expect(validMetaSignature("{}", "sha256=zz", "k")).toBe(false); }); });
describe("search", () => { it("indexes inside part numbers", () => expect(searchTerms("Long KPH65Ah-12N")).toEqual(expect.arrayContaining(["long", "kph65ah", "65ah", "kph65ah12n"]))); it("drops regex characters", () => expect(searchFilter("a.*(")).toEqual({ $and: [{ terms: { $regex: "^a" } }] })); });
describe.skipIf(!existsSync("data/raw/products-1.json"))("real catalogue", () => {
  const all = Array.from({ length: existsSync("data/raw/products-1.json") ? 21 : 0 }, (_, i) => JSON.parse(readFileSync(`data/raw/products-${i + 1}.json`, "utf8"))).flat(); const brands = [...new Set(all.flatMap((x: any) => (x.brands ?? []).map((b: any) => b.name)))] as string[]; const out = all.map((x: any) => toProduct(x, brands));
  it("converts every product cleanly", () => { expect(out).toHaveLength(2079); expect(new Set(out.map((p) => p.slug)).size).toBe(2079); expect(out.filter((p) => p.priceFils === null)).toHaveLength(349); expect(out.filter((p) => /citation|<span|<div|<script|style=/.test(p.descriptionHtml))).toHaveLength(0); expect(out.filter((p) => /&#?\w+;/.test(p.name))).toHaveLength(0); });
  it("never empties a description", () => expect(out.filter((p) => p.descriptionHtml.replace(/<[^>]+>/g, "").trim().length < 20).map((p) => p.slug)).toEqual([]));
  it("reports", () => console.log("guessed brands", out.filter((p) => p.brandGuessed).length, "still none", out.filter((p) => !p.brand).length));
});