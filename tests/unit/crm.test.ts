import { describe, expect, it } from "vitest";
import { canMove, median, shareFairly, wait } from "@/core/crm"; import { orderMessage } from "@/core/order-message"; import { Attribution, cameFrom } from "@/core/attribution"; import { showPhone, waLink } from "@/core/whatsapp-link";
describe("crm rules", () => {
  it("shares by workload", () => expect(shareFairly(["1", "2", "3", "4"], [{ id: "a", open: 3 }, { id: "b", open: 0 }])).toEqual({ 1: "b", 2: "b", 3: "b", 4: "a" }));
  it("shares nothing without staff", () => expect(shareFairly(["1"], [])).toEqual({}));
  it("limits order moves", () => { expect(canMove("New", "Confirmed")).toBe(true); expect(canMove("New", "Delivered")).toBe(false); expect(canMove("Delivered", "New")).toBe(false); });
  it("writes waiting time", () => { const n = new Date("2026-01-02T12:00:00Z"); expect([wait("2026-01-02T11:52:00Z", n), wait("2026-01-02T08:40:00Z", n), wait("2026-01-02T10:00:00Z", n), wait("2025-12-30T10:00:00Z", n)]).toEqual(["8 min", "3 h 20 min", "2 h", "3 days"]); });
  it("takes the middle value", () => expect([median([]), median([5, 1, 9]), median([1, 3])]).toEqual([null, 5, 2]));
  it("keeps the WhatsApp message short", () => { const m = orderMessage({ no: "LSC-2026-00001", lines: Array.from({ length: 80 }, () => ({ name: "x".repeat(200), qty: 2 })), totalFils: 100, needsQuote: false, emirate: "Dubai", url: "https://a.test/" }); expect(m).toContain("and 65 more items"); expect(waLink("+971545815314", m).length).toBeLessThan(2100); });
  it("never shows a false total", () => expect(orderMessage({ no: "A", lines: [], totalFils: 0, needsQuote: true, emirate: "Dubai", url: "" })).not.toContain("AED"));
  it("names the visitor's origin", () => { expect(cameFrom({ referrer: "https://www.google.com/" })).toBe("Google search"); expect(cameFrom({})).toBe("Direct visit"); expect(cameFrom({ source: "newsletter", campaign: "jan" })).toBe("newsletter, jan"); expect(Attribution.parse("junk")).toEqual({}); });
  it("formats UAE phones", () => expect([showPhone("+971545815314"), showPhone("+97145703455")]).toEqual(["+971 54 581 5314", "+971 4 570 3455"]));
});
