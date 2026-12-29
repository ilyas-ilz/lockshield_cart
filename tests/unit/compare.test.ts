import { describe, expect, it } from "vitest";
import { COMPARE_MAX, compareHref, parseCompareIds, rowDiffers, sanitizeIds, specKeys, specValue, toggleCompare } from "@/core/compare";

describe("compare selection", () => {
  it("adds up to three, then refuses a fourth", () => {
    let ids: number[] = [];
    for (const id of [1, 2, 3]) { const r = toggleCompare(ids, id); expect(r.state).toBe("added"); ids = r.ids; }
    expect(ids).toHaveLength(COMPARE_MAX);
    const full = toggleCompare(ids, 4);
    expect(full.state).toBe("full"); expect(full.ids).toEqual([1, 2, 3]);
  });
  it("tapping a selected product removes it, freeing a slot", () => {
    expect(toggleCompare([1, 2, 3], 2)).toEqual({ ids: [1, 3], state: "removed" });
    expect(toggleCompare([1, 3], 4).ids).toEqual([1, 3, 4]);
  });
  it("never duplicates and drops junk ids", () => {
    expect(sanitizeIds([2, 2, "3", 0, -1, 1.5, "x", null, 4, 5])).toEqual([2, 3, 4]);
    expect(sanitizeIds("nope")).toEqual([]);
  });
  it("parses shareable ids from the URL", () => {
    expect(parseCompareIds("12,7,12,abc,9,4")).toEqual([12, 7, 9]);
    expect(parseCompareIds(["5", "6,7"])).toEqual([5, 6, 7]);
    expect(parseCompareIds(undefined)).toEqual([]);
    expect(compareHref([3, 3, 1])).toBe("/compare/?ids=3,1");
  });
});

describe("compare table helpers", () => {
  const a: [string, string][] = [["Material", "Steel"], ["Zones", "2"]];
  const b: [string, string][] = [["material", "Plastic"], ["Battery", "12V"]];
  it("unions spec keys once, first-seen order", () => {
    expect(specKeys([a, b])).toEqual(["Material", "Zones", "Battery"]);
    expect(specValue(b, "Material")).toBe("Plastic");
    expect(specValue(a, "Battery")).toBeNull();
  });
  it("flags rows whose values differ", () => {
    expect(rowDiffers(["Steel", "Plastic"])).toBe(true);
    expect(rowDiffers(["Steel", " steel "])).toBe(false);
    expect(rowDiffers(["2", null])).toBe(true);
    expect(rowDiffers([null, null])).toBe(false);
  });
});
