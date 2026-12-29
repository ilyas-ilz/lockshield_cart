import { describe, expect, it } from "vitest";
import { automationMatches, broadcastEstimateFils, canBroadcast, csvCell, csvObjects, effectiveStatus, fillVars, inSegment, isStop, isUnread, normalizeTags, parseCsv, weightedFils } from "@/core/crm-plus";
describe("crm-plus rules", () => {
  it("normalizes tags once", () => expect(normalizeTags(" VIP, Fire Alarm; vip,, AMC-2027 ")).toEqual(["vip", "fire-alarm", "amc-2027"]));
  it("fills quick-reply variables and leaves unknown blanks visible", () => expect(fillVars("Hi {{name}} from {{company}} {{missing}}", { name: "Ali", company: "ABC" })).toBe("Hi Ali from ABC {{missing}}"));
  it("reads quoted CSV", () => { expect(parseCsv('a,b\r\n"x,y","q""z"\r\n1,2')).toEqual([["a", "b"], ["x,y", 'q"z'], ["1", "2"]]); expect(csvObjects("Name,Phone\nAli,+9715").rows).toEqual([{ name: "Ali", phone: "+9715" }]); });
  it("guards spreadsheet formulas", () => expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)"));
  it("weights deal value", () => expect(weightedFils(100000, 40)).toBe(40000));
  it("estimates UAE broadcast cost", () => { expect(broadcastEstimateFils(1000, "marketing")).toBe(21150); expect(broadcastEstimateFils(1000, "utility")).toBe(5760); });
  it("broadcasts only with clear opt-in", () => { expect(canBroadcast({ consent: { whatsapp: "opted-in", source: "form", at: null, by: null } })).toBe(true); expect(canBroadcast({})).toBe(false); expect(canBroadcast({ consent: { whatsapp: "unknown", source: "", at: null, by: null } })).toBe(false); });
  it("recognizes STOP only as the whole message", () => { expect(isStop(" STOP. ")).toBe(true); expect(isStop("stop please")).toBe(false); });
  it("reads legacy and snoozed conversation status", () => { expect(effectiveStatus({ waitingSince: new Date() })).toBe("open"); expect(effectiveStatus({})).toBe("pending"); expect(effectiveStatus({ status: "snoozed", snoozedUntil: new Date(Date.now() - 1000) })).toBe("open"); });
  it("knows unread chats", () => expect(isUnread({ lastInboundAt: new Date(2000), lastReadAt: new Date(1000) })).toBe(true));
  it("matches segments", () => expect(inSegment({ tags: ["vip"], emirate: "Dubai", consent: { whatsapp: "opted-in", source: "", at: null, by: null } }, { tags: ["VIP"], emirate: "Dubai", consent: "opted-in" })).toBe(true));
  it("matches automations with conditions", () => { expect(automationMatches({ enabled: true, trigger: "inbound-keyword", keyword: "price", conditions: { tag: "vip" }, actions: [] }, { trigger: "inbound-keyword", text: "Price please", tags: ["vip"] })).toBe(true); expect(automationMatches({ enabled: true, trigger: "no-reply", noReplyMinutes: 30, actions: [] }, { trigger: "no-reply", waitingMinutes: 29 })).toBe(false); });
});
