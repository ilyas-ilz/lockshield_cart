import { describe, expect, it } from "vitest";
import { areaPath, donutDash, donutSegments, niceMax, normalizeDonutRows, sameDaySeries, seriesPoints, shouldCountUp, smoothPath } from "@/core/chart-math";

describe("chart-math", () => {
  it("niceMax rounds to 1/2/5 steps", () => {
    expect(niceMax(0)).toBe(1); expect(niceMax(3)).toBe(5); expect(niceMax(260000)).toBe(500000); expect(niceMax(100)).toBe(100);
  });
  it("smoothPath passes through endpoints", () => {
    const d = smoothPath([{ x: 0, y: 10 }, { x: 10, y: 0 }, { x: 20, y: 10 }]);
    expect(d.startsWith("M 0 10")).toBe(true); expect(d.endsWith("20 10")).toBe(true); expect(d).toContain("C");
    expect(smoothPath([])).toBe("");
  });
  it("areaPath closes to baseline", () => {
    expect(areaPath([{ x: 0, y: 5 }, { x: 10, y: 5 }], 20)).toContain("L 10 20 L 0 20 Z");
  });
  it("seriesPoints scales into the box", () => {
    const { pts, max } = seriesPoints([0, 50, 100], 106, 56, 6);
    expect(max).toBe(100); expect(pts[0]).toEqual({ x: 6, y: 50 }); expect(pts[2]).toEqual({ x: 100, y: 6 });
  });
  it("donutSegments fractions sum to one with gaps", () => {
    const s = donutSegments([50, 30, 20]);
    expect(s.map((x) => x.frac)).toEqual([0.5, 0.3, 0.2]);
    expect(s[1]!.start).toBe(0.5); expect(s[0]!.length).toBeLessThan(0.5);
    expect(donutSegments([0, 0]).every((x) => x.length === 0)).toBe(true);
  });
  it("normalizeDonutRows merges duplicates and orders deterministically", () => {
    const rows = [{ label: "Website checkout", n: 1 }, { label: "WhatsApp", n: 2 }, { label: "Website checkout", n: 1 }, { label: "Phone", n: 2 }];
    expect(normalizeDonutRows(rows)).toEqual([{ label: "Phone", n: 2 }, { label: "Website checkout", n: 2 }, { label: "WhatsApp", n: 2 }]);
    expect(normalizeDonutRows([...rows].reverse())).toEqual(normalizeDonutRows(rows));
  });
  it("sameDaySeries only matches identical days and values", () => {
    const a = [{ day: "2026-12-28", n: 0 }, { day: "2026-12-29", n: 2 }];
    expect(sameDaySeries(a, [...a])).toBe(true);
    expect(sameDaySeries(a, [{ day: "2026-12-28", n: 0 }, { day: "2026-12-29", n: 1 }])).toBe(false);
    expect(sameDaySeries(a, [{ day: "2026-12-27", n: 0 }, { day: "2026-12-29", n: 2 }])).toBe(false);
    expect(sameDaySeries(a, a.slice(0, 1))).toBe(false);
  });
  it("shouldCountUp never animates small KPI values", () => {
    expect([shouldCountUp(0), shouldCountUp(2), shouldCountUp(10), shouldCountUp(11)]).toEqual([false, false, false, true]);
    expect([shouldCountUp(0, "aed"), shouldCountUp(10_000, "aed"), shouldCountUp(10_001, "aed")]).toEqual([false, false, true]);
  });
  it("donutDash is zero before mount and deterministic after", () => {
    const [seg] = donutSegments([1, 1]);
    expect(donutDash(seg!, 100, false)).toBe("0 100");
    expect(donutDash(seg!, 100, true)).toBe("48.8 100");
  });
});
