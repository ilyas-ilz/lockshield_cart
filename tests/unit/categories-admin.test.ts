import { describe, expect, it } from "vitest";
import { categoryStats, descendantIds, healthOf, movePlan, type CatLike } from "@/core/categories-admin";
const rows: CatLike[] = [
  { id: 1, parentId: 0, path: "battery", slug: "battery", intro: true, answers: 2, count: 116 },
  { id: 2, parentId: 1, path: "battery/sealed", slug: "sealed", intro: false, answers: 0, count: 109 },
  { id: 3, parentId: 0, path: "lights", slug: "lights", intro: true, answers: 0, count: 152 },
  { id: 4, parentId: 3, path: "lights/cbs", slug: "cbs", intro: false, answers: 1, count: 11 },
];
describe("category health", () => {
  it("one state per category", () => {
    expect(healthOf(rows[0]!)).toBe("complete"); expect(healthOf(rows[1]!)).toBe("missing-both");
    expect(healthOf(rows[2]!)).toBe("missing-faqs"); expect(healthOf(rows[3]!)).toBe("missing-intro");
  });
  it("stats never double-count subcategory products", () => {
    expect(categoryStats(rows)).toEqual({ total: 4, topLevel: 2, products: 268, missingIntro: 2, withFaqs: 2, needsFaqs: 2 });
  });
});
describe("category move plan", () => {
  it("rewrites descendant paths", () => {
    expect(movePlan(rows, 1, 3)).toEqual({ moves: [{ id: 1, from: "battery", to: "lights/battery" }, { id: 2, from: "battery/sealed", to: "lights/battery/sealed" }] });
    expect(descendantIds(rows, 3)).toEqual(new Set([4]));
  });
  it("refuses cycles, same parent and taken addresses", () => {
    expect(movePlan(rows, 1, 2)).toHaveProperty("error"); expect(movePlan(rows, 2, 1)).toHaveProperty("error");
    expect(movePlan([...rows, { id: 5, parentId: 3, path: "lights/battery", slug: "battery", intro: true, answers: 1, count: 0 }], 1, 3)).toHaveProperty("error");
  });
});
