import { describe, expect, it } from "vitest";
import { effectiveStatus, fillVars, isStart, isStop, isUnread, normalizeTags, varNames, windowLeftMs } from "@/core/crm-plus";
describe("whatsapp inbox rules", () => {
  it("wakes a snoozed chat after its time and keeps it snoozed before", () => {
    const now = new Date("2026-12-29T10:00:00Z");
    expect(effectiveStatus({ status: "snoozed", snoozedUntil: new Date("2026-12-30T10:00:00Z") }, now)).toBe("snoozed");
    expect(effectiveStatus({ status: "snoozed", snoozedUntil: new Date("2026-12-29T09:00:00Z") }, now)).toBe("open");
    expect(effectiveStatus({ status: "resolved", waitingSince: now }, now)).toBe("resolved");
  });
  it("is unread only when the last inbound is after the last read", () => {
    expect(isUnread({ lastInboundAt: new Date(2000), lastReadAt: new Date(1000) })).toBe(true);
    expect(isUnread({ lastInboundAt: new Date(1000), lastReadAt: new Date(2000) })).toBe(false);
    expect(isUnread({ lastInboundAt: new Date(1000), lastReadAt: null })).toBe(true);
    expect(isUnread({})).toBe(false);
  });
  it("counts the 24 hour free-reply window down to zero, never below", () => {
    const now = new Date("2026-12-29T10:00:00Z");
    expect(windowLeftMs(new Date("2026-12-29T09:00:00Z"), now)).toBe(23 * 3_600_000);
    expect(windowLeftMs(new Date("2026-12-27T09:00:00Z"), now)).toBe(0);
    expect(windowLeftMs(null, now)).toBe(0);
  });
  it("treats STOP and START as whole messages only", () => {
    expect(isStop("STOP")).toBe(true); expect(isStop(" unsubscribe. ")).toBe(true);
    expect(isStop("please stop the alarm")).toBe(false); expect(isStart("START")).toBe(true);
    expect(isStart("start the pump")).toBe(false);
  });
  it("fills quick-reply blanks and names the ones left empty", () => {
    const text = fillVars("Hello {{name}} from {{company}}, this is {{staff}}", { name: "Ali", company: "", staff: "Sara" });
    expect(text).toBe("Hello Ali from {{company}}, this is Sara");
    expect(varNames(text)).toEqual(["company"]);
  });
  it("stores chat tags one way", () => expect(normalizeTags("VIP, Fire Alarm; vip")).toEqual(["vip", "fire-alarm"]));
});
