import { describe, expect, it } from "vitest";
import { isAvailable, lineDiff, lineQuantities, maxQty, movementKey, nextCycle, refillState, shouldMove, stockLabel, stockState } from "@/core/stock";
describe("stock labels", () => {
  it("legacy untracked keeps inStock behaviour", () => {
    expect(stockLabel({ inStock: true })).toBe("In Stock");
    expect(stockLabel({ inStock: false })).toBe("Available on Request");
    expect(maxQty({ inStock: true })).toBeNull();
  });
  it("tracked quantity drives label", () => {
    const p = { inStock: true, trackStock: true, stockQty: 20, lowStockAt: 5, showStockQty: true };
    expect(stockLabel(p)).toBe("In Stock");
    expect(stockLabel({ ...p, stockQty: 1 })).toBe("Only 1 available");
    expect(stockLabel({ ...p, stockQty: 3 })).toBe("Only 3 available");
    expect(stockLabel({ ...p, stockQty: 3, showStockQty: false })).toBe("Low stock");
    expect(stockLabel({ ...p, stockQty: 0 })).toBe("Available on Request");
    expect(isAvailable({ ...p, stockQty: 0 })).toBe(false);
    expect(maxQty({ ...p, stockQty: 3 })).toBe(3);
  });
  it("threshold boundary and defaults", () => {
    expect(stockState({ inStock: true, trackStock: true, stockQty: 5 })).toBe("low");
    expect(stockState({ inStock: true, trackStock: true, stockQty: 6 })).toBe("in");
    expect(refillState({ inStock: true, trackStock: true, stockQty: 0 })).toBe("out");
    expect(refillState({ inStock: false })).toBe("untracked");
  });
});
describe("decrement idempotency", () => {
  it("reserve once, release once, re-reserve after un-cancel", () => {
    const keys: string[] = [];
    expect(shouldMove(keys, "reserve", "o1", 7)).toBe(true);
    keys.push(movementKey("reserve", "o1", 7, nextCycle(keys, "reserve", "o1", 7)));
    expect(shouldMove(keys, "reserve", "o1", 7)).toBe(false); // retry/confirm/deliver: no double decrement
    expect(shouldMove(keys, "release", "o1", 7)).toBe(true);
    keys.push(movementKey("release", "o1", 7, nextCycle(keys, "release", "o1", 7)));
    expect(shouldMove(keys, "release", "o1", 7)).toBe(false); // cancel twice: restock once
    expect(shouldMove(keys, "reserve", "o1", 7)).toBe(true); // un-cancel re-reserves, new cycle key
    expect(movementKey("reserve", "o1", 7, nextCycle(keys, "reserve", "o1", 7))).toBe("reserve:o1:7:1");
  });
  it("aggregates lines and diffs edits", () => {
    expect(lineQuantities([{ productId: 1, qty: 2 }, { productId: 1, qty: 3 }, { productId: null, qty: 9 }]).get(1)).toBe(5);
    expect([...lineDiff([{ productId: 1, qty: 5 }], [{ productId: 1, qty: 2 }, { productId: 2, qty: 1 }])]).toEqual([[1, -3], [2, 1]]);
  });
});
