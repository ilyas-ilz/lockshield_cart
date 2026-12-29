import { describe, expect, it } from "vitest";
import { guideTopic, shelfOrder, shortGroup, splitSpecs, type ShelfItem } from "@/core/shelf";
const p = (id: number, top: number, group: number, ready: 0 | 1 | 2 = 0, brand: string | null = null): ShelfItem => ({ id, top, group, ready, brand });
describe("featured order", () => {
  it("mixes groups and puts things people can buy first", () => {
    const items = [...Array.from({ length: 6 }, (_, i) => p(i + 1, 1, 10)), p(20, 2, 20), p(21, 2, 21), p(30, 3, 30, 2)], o = shelfOrder(items);
    expect(o.slice(0, 4)).toEqual([1, 20, 2, 21]); expect(o.at(-1)).toBe(30); expect([...o].sort((a, b) => a - b)).toEqual(items.map((x) => x.id).sort((a, b) => a - b));
  });
  it("alternates brands inside one group", () => expect(shelfOrder([p(1, 1, 1, 0, "a"), p(2, 1, 1, 0, "a"), p(3, 1, 1, 0, "b")])).toEqual([1, 3, 2]));
  it("gives the same order when it runs again", () => { const l = Array.from({ length: 40 }, (_, i) => p(i, i % 3, i % 7, (i % 3) as 0 | 1 | 2, String(i % 4))), a = shelfOrder(l); expect(shelfOrder(a.map((id) => l[id]!))).toEqual(a); });
  it("copes with nothing", () => expect(shelfOrder([])).toEqual([]));
});
describe("specifications", () => {
  it("takes the lines out of the text", () => {
    const r = splitSpecs("<p>A strong coupling.</p><p>Technical Specification</p><p>Nominal size: 6 inch (dn150)<br />Material: ductile iron<br />Finish: red epoxy</p>");
    expect(r.rows).toEqual([["Nominal size", "6 inch (dn150)"], ["Material", "ductile iron"], ["Finish", "red epoxy"]]); expect(r.rest).toBe("<p>A strong coupling.</p>");
  });
  it("reads lists with bold labels", () => { const r = splitSpecs("<ul><li><strong>Finish:</strong> red</li><li><strong>Size:</strong> 2 inch</li><li><strong>Weight:</strong> 4 kg</li></ul><p>Good.</p>"); expect(r.rows).toHaveLength(3); expect(r.rest).toBe("<p>Good.</p>"); });
  it("leaves ordinary text alone", () => { const h = "<p>Note: read the label. It matters.</p><p>Two sizes.</p>"; expect(splitSpecs(h)).toEqual({ rows: [], rest: h }); });
  it("shortens class names", () => { expect(shortGroup("Class A, B – Foam Extinguishers (AFFF)")).toBe("Foam Extinguishers (AFFF)"); expect(shortGroup("Fire Pumps")).toBe("Fire Pumps"); });
});

describe("guideTopic", () => {
  const cats = [{ name: "Fire Alarm Products", count: 1075 }, { name: "Fire Hose Reels", count: 30 }, { name: "Battery", count: 116 }, { name: "Fire Alarm Cables", count: 9 }, { name: "Class B, E, C – Carbon Dioxide (CO₂)", count: 21 }];
  it("finds the group a guide is about", () => { expect(guideTopic("Which Fire Hose Reels in UAE Are Right for Your Building?", cats)?.name).toBe("Fire Hose Reels"); expect(guideTopic("Fire Alarm Battery Supplier UAE", [cats[2]!, cats[1]!])?.name).toBe("Battery"); });
  it("prefers the closest group over a larger one", () => expect(guideTopic("Fire Alarm Cables Suppliers in the UAE", cats)?.name).toBe("Fire Alarm Cables"));
  it("finds nothing when no group fits", () => { expect(guideTopic("How to Choose Reliable Fire Rated Doors", cats)).toBeNull(); expect(guideTopic("Fire safety in the UAE", cats)).toBeNull(); });
});
