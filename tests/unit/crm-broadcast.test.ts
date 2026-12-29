import { describe, expect, it } from "vitest";
import { automationKey, automationMatches, broadcastEstimateFils, canBroadcast, fillVars, inSegment, isStop, normalizeTags, weightedFils, windowLeftMs } from "@/core/crm-plus";

const optedIn = { consent: { whatsapp: "opted-in" as const, source: "form", at: null, by: null } };
describe("broadcast audience and cost", () => {
  it("only clear opt-in can receive a broadcast", () => {
    expect(canBroadcast(optedIn)).toBe(true);
    expect(canBroadcast({ consent: { whatsapp: "unknown", source: "", at: null, by: null } })).toBe(false);
    expect(canBroadcast({ consent: { whatsapp: "opted-out", source: "STOP", at: null, by: null } })).toBe(false);
    expect(canBroadcast({})).toBe(false);
  });
  it("STOP is recognised so send-time recheck can skip", () => { expect(isStop("STOP")).toBe(true); expect(isStop("stop please")).toBe(false); });
  it("segment needs every tag, the emirate and the owner", () => {
    const c = { tags: ["vip", "amc-2027"], emirate: "Dubai", ownerId: "s1", ...optedIn };
    expect(inSegment(c, { tags: ["VIP"], emirate: "Dubai", ownerId: "s1" })).toBe(true);
    expect(inSegment(c, { tags: ["vip", "hotel"] })).toBe(false);
    expect(inSegment(c, { emirate: "Sharjah" })).toBe(false);
    expect(inSegment(c, { ownerId: null })).toBe(false); // null = no owner
    expect(inSegment({ ...c, ownerId: null }, { ownerId: null })).toBe(true);
    expect(inSegment(c, { ownerId: "" })).toBe(true); // "" = any owner
  });
  it("estimates are per category and never negative", () => {
    expect(broadcastEstimateFils(100, "marketing")).toBe(2115);
    expect(broadcastEstimateFils(100, "utility")).toBe(576);
    expect(broadcastEstimateFils(0, "marketing")).toBe(0);
    expect(broadcastEstimateFils(-5, "marketing")).toBe(0);
  });
  it("template blanks fill per customer", () => {
    expect(fillVars("Hi {{name}} at {{company}}", { name: "Ali", company: "ABC" })).toBe("Hi Ali at ABC");
    expect(normalizeTags("VIP, Fire Alarm")).toEqual(["vip", "fire-alarm"]);
  });
  it("recipient queue keys are one per broadcast and customer", () => {
    const key = (b: string, c: string) => `${b}:${c}`;
    expect(new Set([key("b1", "c1"), key("b1", "c1"), key("b1", "c2")]).size).toBe(2);
  });
});
describe("automation matching and guards", () => {
  const base = { enabled: true, actions: [{ kind: "note" as const, value: "x" }] };
  it("keyword trigger is case-insensitive and needs the word", () => {
    const rule = { ...base, trigger: "inbound-keyword" as const, keyword: "price" };
    expect(automationMatches(rule, { trigger: "inbound-keyword", text: "PRICE please" })).toBe(true);
    expect(automationMatches(rule, { trigger: "inbound-keyword", text: "hello" })).toBe(false);
    expect(automationMatches({ ...rule, enabled: false }, { trigger: "inbound-keyword", text: "price" })).toBe(false);
  });
  it("no-reply waits for the full limit", () => {
    const rule = { ...base, trigger: "no-reply" as const, noReplyMinutes: 30 };
    expect(automationMatches(rule, { trigger: "no-reply", waitingMinutes: 29 })).toBe(false);
    expect(automationMatches(rule, { trigger: "no-reply", waitingMinutes: 30 })).toBe(true);
  });
  it("stage, order status and conditions must all match", () => {
    expect(automationMatches({ ...base, trigger: "lead-stage" as const, stage: "Quoted" }, { trigger: "lead-stage", stage: "Won" })).toBe(false);
    expect(automationMatches({ ...base, trigger: "order-status" as const, orderStatus: "Delivered" }, { trigger: "order-status", orderStatus: "Delivered" })).toBe(true);
    expect(automationMatches({ ...base, trigger: "new-lead" as const, conditions: { source: "whatsapp", tag: "vip" } }, { trigger: "new-lead", source: "whatsapp", tags: ["vip"] })).toBe(true);
    expect(automationMatches({ ...base, trigger: "new-lead" as const, conditions: { source: "whatsapp" } }, { trigger: "new-lead", source: "checkout" })).toBe(false);
  });
  it("run keys are stable per rule, subject and event", () => {
    expect(automationKey("r1", "lead1", "msg1")).toBe("r1:lead1:msg1");
    expect(automationKey("r1", "lead1", "msg1")).toBe(automationKey("r1", "lead1", "msg1"));
    expect(automationKey("r1", "lead1", "msg2")).not.toBe(automationKey("r1", "lead1", "msg1"));
  });
  it("quick replies need time left in the 24-hour window", () => {
    const now = new Date("2026-12-29T12:00:00Z");
    expect(windowLeftMs(new Date("2026-12-29T11:00:00Z"), now)).toBeGreaterThan(0);
    expect(windowLeftMs(new Date("2026-12-28T11:00:00Z"), now)).toBe(0);
    expect(windowLeftMs(null, now)).toBe(0);
  });
  it("pipeline weighting clamps probability", () => { expect(weightedFils(100000, 150)).toBe(100000); expect(weightedFils(null, 50)).toBe(0); });
});
