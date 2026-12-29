import { describe, expect, it } from "vitest";
import { bare, endOf, planRedirect } from "@/core/redirects"; import { readCsv, readPrices } from "@/core/prices-csv"; import { workMinutes } from "@/core/dates";
describe("redirects", () => {
  it("cleans addresses", () => { expect(bare("https://www.lockshieldcart.com/Old-Page/?a=1#x")).toBe("old-page"); expect(bare("/shop/%C3%A9/")).toBe("shop/é"); });
  it("always arrives in one hop", () => { const m = new Map([["a", "/b/"], ["x", "/a/"]]); const p = planRedirect("/b/", "/c/", m); expect(p.get("b")).toBe("/c/"); expect(p.get("a")).toBe("/c/"); const q = planRedirect("/n/", "/x/", new Map([["x", "/a/"], ["a", "/z/"]])); expect(q.get("n")).toBe("/z/"); });
  it("refuses circles and unsafe targets", () => { const m = new Map([["a", "/b/"]]); expect(() => planRedirect("/b/", "/a/", m)).toThrow(/circles/); expect(() => planRedirect("/a/", "/a/", new Map())).toThrow(/circles/); expect(() => planRedirect("/a/", "//evil.com", new Map())).toThrow(); expect(() => planRedirect("/a/", "javascript:alert(1)", new Map())).toThrow(); expect(() => planRedirect("/", "/a/", new Map())).toThrow(/home/); });
  it("survives a circle already in the list", () => expect(endOf("/a/", new Map([["a", "/b/"], ["b", "/a/"]]))).toBeNull());
});
describe("price files", () => {
  it("reads quotes, semicolons and Windows line ends", () => { expect(readCsv('\ufeffID;Name\r\n1;"A; ""b"""\r\n')).toEqual([["ID", "Name"], ["1", 'A; "b"']]); });
  it("never turns a bad or empty price into zero", () => { const r = readPrices("ID,Price\n1,\n2,abc\n3,0\n4,\"1,250.50\"\n5,ask"); expect(r.rows.find((x) => x.line === 2)).not.toHaveProperty("priceFils"); expect(r.rows.find((x) => x.line === 3)).not.toHaveProperty("priceFils"); expect(r.errors).toHaveLength(2); expect(r.rows.find((x) => x.line === 5)).toMatchObject({ priceFils: 125050 }); expect(r.rows.find((x) => x.line === 6)).toMatchObject({ priceFils: null }); });
  it("explains a missing column and repeated rows", () => { expect(readPrices("Name,Price\na,1").errors[0]).toMatch(/ID/); expect(readPrices("ID,Price\n1,5\n1,6").errors[0]).toMatch(/twice/); });
});
it("counts only shop hours", () => { const d = (s: string) => new Date(s + "+04:00"); expect(workMinutes(d("2026-12-21T19:30:00"), d("2026-12-22T09:15:00"))).toBe(45); expect(workMinutes(d("2026-12-26T19:50:00"), d("2026-12-28T09:05:00"))).toBe(15); expect(workMinutes(d("2026-12-22T22:00:00"), d("2026-12-23T08:00:00"))).toBe(0); });
