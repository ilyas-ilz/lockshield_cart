import { describe, expect, it } from "vitest";
import { dayStart, daysOf, fromDay, isPastDue, month, pastDueError, shiftMonth, todayDubai, ymOf } from "@/core/dates";
describe("Dubai dates", () => {
  it("starts the day at midnight in Dubai", () => { expect(dayStart(new Date("2026-12-21T21:00:00Z")).toISOString()).toBe("2026-12-21T20:00:00.000Z"); expect(ymOf(new Date("2026-12-31T20:30:00Z"))).toBe("2027-01"); });
  it("gives month limits", () => { const m = month("2026-02"); expect([m.from.toISOString(), m.to.toISOString(), m.label]).toEqual(["2026-01-31T20:00:00.000Z", "2026-02-28T20:00:00.000Z", "February 2026"]); expect(month("rubbish").ym).toBe(ymOf()); });
  it("moves across years", () => expect([shiftMonth("2026-01", -1), shiftMonth("2026-12", 1)]).toEqual(["2025-12", "2027-01"]));
  it("reads dates as Dubai time", () => { expect(fromDay("2026-12-24", "14:00")!.toISOString()).toBe("2026-12-24T10:00:00.000Z"); expect(fromDay("2026-02-31x")).toBeNull(); expect(fromDay("")).toBeNull(); });
  it("lists days up to today", () => expect(daysOf("2026-12", new Date("2026-12-03T05:00:00Z"))).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]));
  it("names today in Dubai", () => { expect(todayDubai(new Date("2026-12-26T19:30:00Z"))).toBe("2026-12-26"); expect(todayDubai(new Date("2026-12-26T20:30:00Z"))).toBe("2026-12-27"); });
  it("refuses a past due date, with a minute of grace", () => { const now = new Date("2026-12-26T10:00:00Z"); expect(pastDueError(fromDay("2026-12-26", "13:00"), now)).toBe("Choose today or a future date"); expect(pastDueError(fromDay("2026-12-25", "23:00"), now)).toBe("Choose today or a future date"); expect(pastDueError(fromDay("2026-12-26", "14:00"), now)).toBeNull(); expect(pastDueError(fromDay("2026-12-27", "09:00"), now)).toBeNull(); expect(pastDueError(null, now)).toBeNull(); expect(isPastDue(new Date(now.getTime() - 30_000), now)).toBe(false); expect(isPastDue(new Date(now.getTime() - 61_000), now)).toBe(true); });
});
it("greets by the time in Dubai, not the server's", async () => { const { hello } = await import("@/core/dates"); expect(["2026-12-24T00:00Z", "2026-12-24T07:59Z", "2026-12-24T08:00Z", "2026-12-24T13:00Z", "2026-12-24T23:59Z"].map((d) => hello(new Date(d)))).toEqual(["Good morning", "Good morning", "Good afternoon", "Good evening", "Good evening"]); });
