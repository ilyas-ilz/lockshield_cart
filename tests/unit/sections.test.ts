import { describe, expect, it } from "vitest";
import { SECTIONS, blank, headingId, parseSections } from "@/core/sections";
import { cleanHtml, siteHref } from "@/core/html";
import { aed, toFils } from "@/core/money";
const hero = (d = {}, id = "a", hidden = false) => ({ id, type: "hero", hidden, data: { title: "Fire safety", ...d } });
describe("page sections", () => {
  it("fills missing values", () => expect(parseSections([hero()])[0]!.data).toMatchObject({ title: "Fire safety", theme: "white", buttons: [], tiles: [] }));
  it("names the section with the problem", () => expect(() => parseSections([hero({ title: "" })])).toThrow("Main banner (section 1): Heading is empty"));
  it("refuses unknown types", () => expect(() => parseSections([{ id: "a", type: "script", data: {} }])).toThrow("unknown type"));
  it.each(["javascript:alert(1)", "//evil.test", "data:text/html,x"])("refuses the link %s", (h) => expect(() => parseSections([hero({ buttons: [{ label: "Go", href: h }] })])).toThrow());
  it("strips unsafe HTML", () => { const h = parseSections([{ id: "t", type: "text", data: { title: "", html: '<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:x">l</a></p><iframe src="https://x.test"></iframe>' } }])[0]!.data.html; expect(h).not.toMatch(/script|onclick|iframe|javascript/); expect(h).toContain("Hi"); });
  it("refuses pictures outside our storage", () => expect(() => parseSections([hero({ pictures: [{ image: { key: "https://x.test/a.png", alt: "" } }] })])).toThrow());
  it("keeps one main heading and skips hidden sections", () => expect(headingId(parseSections([hero({}, "a", true), hero({}, "b"), hero({}, "c")]))).toBe("b"));
  it("has unique field names and a blank for each type", () => { for (const d of Object.values(SECTIONS)) { expect(new Set(d.fields.map((f) => f.name)).size).toBe(d.fields.length); expect(Object.keys(blank(d.fields))).toHaveLength(d.fields.length); } });
});
describe("html and money", () => {
  it("makes old links relative", () => expect([siteHref("https://www.lockshieldcart.com/shop"), siteHref("/blog/?a=1"), siteHref("https://x.test/a")]).toEqual(["/shop/", "/blog/?a=1", "https://x.test/a"]));
  it("drops shortcodes and empty headings", () => expect(cleanHtml("<h1>Title</h1><h2> </h2>[contact id=1]<p>Text</p>")).toBe("<h2>Title</h2><p>Text</p>"));
  it("reads prices", () => expect([toFils("1,250.5"), toFils("AED 185"), toFils(""), toFils("abc"), toFils("-5")]).toEqual([125050, 18500, null, null, null]));
  it("formats prices", () => expect(aed(373422)).toBe("AED 3,734.22"));
});
