import { describe, expect, it } from "vitest";
import { availabilityParam, clampPrice, parseAvailability, parseBrands, parseView, priceBounds } from "../../src/core/list-filters";
describe("list filter params", () => {
  it("parses repeated and comma brands, deduped, legacy single kept", () => {
    expect(parseBrands([["solo", "hioki"], "solo,detectadusta"])).toEqual(["solo", "hioki", "detectadusta"]);
    expect(parseBrands(["solo"])).toEqual(["solo"]);
    expect(parseBrands([undefined])).toEqual([]);
  });
  it("availability: new param wins, legacy stock=1 maps to in", () => {
    expect(parseAvailability("request", "1")).toBe("request");
    expect(parseAvailability(undefined, "1")).toBe("in");
    expect(parseAvailability("bogus", undefined)).toBe("");
    expect(availabilityParam(true, true)).toBe("");
    expect(availabilityParam(false, true)).toBe("request");
  });
  it("price bounds pad outward to whole AED and never clip the dearest product", () => {
    expect(priceBounds({ minFils: 8500, maxFils: 1015000 })).toEqual({ min: 85, max: 10150 });
    expect(priceBounds(null)).toBeNull();
    expect(clampPrice(99999, 0, 1500)).toBe(1500);
  });
  it("view defaults to grid", () => { expect(parseView("list")).toBe("list"); expect(parseView(null)).toBe("grid"); });
});
