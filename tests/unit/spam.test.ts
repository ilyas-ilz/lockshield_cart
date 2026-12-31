import { describe, expect, it } from "vitest";
import { botUa, scoreSpam, tooFast } from "@/core/spam";
describe("spam scoring", () => {
  it("lets a normal verified enquiry through", () => { const s = scoreSpam({ human: "ok", name: "Ahmed", company: "ABC Contracting", email: "ahmed@abc.ae", message: "Need 20 smoke detectors", elapsed: 20000 }); expect(s.held).toBe(false); expect(s.score).toBe(0); });
  it("holds link/keyword/disposable pile-up", () => { const s = scoreSpam({ human: "unverified", email: "x@mailinator.com", message: "SEO services backlinks https://bit.ly/a https://x.example https://y.example", elapsed: 100 }); expect(s.held).toBe(true); expect(s.reasons.length).toBeGreaterThan(3); });
  it("does not hold one link from a verified customer", () => { expect(scoreSpam({ human: "ok", message: "Same as https://example.com/panel", elapsed: 9000 }).held).toBe(false); });
  it("fill time and bot UA", () => { expect(tooFast(100)).toBe(true); expect(tooFast(9000)).toBe(false); expect(tooFast(undefined)).toBe(false); expect(botUa("python-requests/2")).toBe(true); expect(botUa("Mozilla/5.0 Chrome")).toBe(false); });
});
