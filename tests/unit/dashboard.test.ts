import { describe, expect, it } from "vitest";
import { deltaText, fillDays, funnelPct, parseRange, periodFor } from "@/core/dates";
// 26 Dec 2026, 10:00 in Dubai.
const now = new Date("2026-12-26T06:00:00Z");
describe("dashboard periods", () => {
  it("reads the range, defaulting to 30 days", () => {
    expect([parseRange("today"), parseRange("7d"), parseRange("30d"), parseRange("month")]).toEqual(["today", "7d", "30d", "month"]);
    expect([parseRange(undefined), parseRange("rubbish"), parseRange(["7d"])]).toEqual(["30d", "30d", "30d"]);
  });
  it("today compares with yesterday", () => {
    const p = periodFor("today", now);
    expect([p.from.toISOString(), p.to.toISOString(), p.prevFrom.toISOString(), p.prevTo.toISOString()]).toEqual(["2026-12-25T20:00:00.000Z", "2026-12-26T20:00:00.000Z", "2026-12-24T20:00:00.000Z", "2026-12-25T20:00:00.000Z"]);
    expect(p.days).toEqual(["2026-12-26"]);
  });
  it("7 and 30 days include today and compare with the same length before", () => {
    const w = periodFor("7d", now), m = periodFor("30d", now);
    expect([w.days.length, w.days[0], w.days.at(-1)]).toEqual([7, "2026-12-20", "2026-12-26"]);
    expect(w.prevTo).toEqual(w.from); expect(w.from.getTime() - w.prevFrom.getTime()).toBe(7 * 86_400_000);
    expect([m.days.length, m.days[0]]).toEqual([30, "2026-11-27"]);
    expect(m.prevTo).toEqual(m.from); expect(m.from.getTime() - m.prevFrom.getTime()).toBe(30 * 86_400_000);
  });
  it("this month compares with the previous calendar month", () => {
    const p = periodFor("month", now);
    expect([p.label, p.prevLabel, p.days.length, p.days[0], p.days.at(-1)]).toEqual(["December 2026", "November 2026", 26, "2026-12-01", "2026-12-26"]);
    expect([p.prevFrom.toISOString(), p.prevTo.toISOString()]).toEqual(["2026-10-31T20:00:00.000Z", "2026-11-30T20:00:00.000Z"]);
    expect(periodFor("month", new Date("2027-01-02T06:00:00Z")).prevLabel).toBe("December 2026");
  });
});
describe("dashboard numbers in plain words", () => {
  it("writes the change, never dividing by zero", () => {
    expect(deltaText(15, 10)).toBe("▲ 50% more than the period before");
    expect(deltaText(5, 10)).toBe("▼ 50% less than the period before");
    expect(deltaText(10, 10)).toBe("Same as the period before");
    expect(deltaText(3, 0)).toBe("▲ New — none in the period before");
    expect(deltaText(0, 0)).toBe("Same as the period before");
    expect(deltaText(0, 4)).toBe("▼ 100% less than the period before");
  });
  it("fills quiet days with zero", () => {
    expect(fillDays(["2026-12-24", "2026-12-25", "2026-12-26"], [{ day: "2026-12-25", n: 4 }])).toEqual([{ day: "2026-12-24", n: 0 }, { day: "2026-12-25", n: 4 }, { day: "2026-12-26", n: 0 }]);
    expect(fillDays([], [{ day: "2026-12-25", n: 4 }])).toEqual([]);
  });
  it("gives funnel percents of the step before", () => {
    expect([funnelPct(5, 10), funnelPct(0, 10), funnelPct(12, 10), funnelPct(3, 0), funnelPct(0, 0)]).toEqual([50, 0, 120, null, null]);
  });
});
