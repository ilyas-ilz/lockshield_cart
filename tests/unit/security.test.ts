import { describe, expect, it } from "vitest";
import { csp } from "@/core/csp";
import { cleanHtml, siteHref } from "@/core/html";
import { weakPassword } from "@/core/passwords";
import { parseSections } from "@/core/sections";
import { counter, visitorKey } from "@/core/visitor";
import { openAs, SAFE_KEY } from "@/server/media";
import { sayable, Denied } from "@/server/staff";
import { Conflict } from "@/server/repos/orders";

describe("content policy", () => {
  it("staff pages run only marked scripts", () => { const p = csp({ nonce: "abc" }), s = p.match(/script-src ([^;]+)/)![1]!; expect(s).toBe("'self' 'nonce-abc'"); expect(p).toContain("object-src 'none'"); });
  it("allows uploads to the storage with the bucket name in front, and nothing else", () => { const p = csp({ storage: "https://acc.r2.cloudflarestorage.com", media: "https://img.example.com/x" }); expect(p).toContain("connect-src 'self' https://acc.r2.cloudflarestorage.com https://*.acc.r2.cloudflarestorage.com;"); expect(p).toContain("img-src 'self' data: blob: https://img.example.com;"); });
  it("a local picture folder adds no address, and live pages never allow eval", () => { const p = csp({ media: "/media" }); expect(p).toContain("img-src 'self' data: blob:;"); expect(p).not.toContain("unsafe-eval"); expect(csp({ https: true })).toContain("upgrade-insecure-requests"); });
});
describe("visitors", () => {
  it("counts a whole IPv6 line as one visitor", () => { expect(visitorKey("2001:db8:1:2:aaaa::1")).toBe(visitorKey("2001:0db8:0001:0002:ffff:1:2:3")); expect(visitorKey("2001:db8:1:3::1")).not.toBe(visitorKey("2001:db8:1:2::1")); });
  it("keeps normal addresses", () => { expect(visitorKey(" 10.0.0.1 ")).toBe("10.0.0.1"); expect(visitorKey("::ffff:10.0.0.1")).toBe("10.0.0.1"); expect(visitorKey("::1")).toBe("0:0:0:0::"); });
  it("stops after the limit and starts again later, without growing forever", () => { const c = counter(2, 1000, 3); expect([c("a", 0), c("a", 1), c("a", 2)]).toEqual([true, true, false]); expect(c("a", 2000)).toBe(true); for (const k of "bcdefgh") expect(c(k, 2000)).toBe(true); });
});
describe("files", () => {
  it("never climbs to another folder", () => { for (const k of ["public/../private/x", "public/img/..", "private/a/../../b", "../x", "public//..", "public/.env"]) expect(SAFE_KEY.test(k), k).toBe(false); expect(SAFE_KEY.test("public/img/0a1b-640.webp")).toBe(true); expect(SAFE_KEY.test("private/boq/2026-12/ab.pdf")).toBe(true); });
  it("shows photos and only downloads the rest, with the real ending", () => { expect(openAs("private/x/a.jpg", "roof.jpg")).toEqual({ type: "image/jpeg", disposition: "inline; filename*=UTF-8''roof.jpg" }); const o = openAs("private/x/a.csv", "invoice.hta"); expect(o.type).toBe("application/octet-stream"); expect(o.disposition).toBe("attachment; filename*=UTF-8''invoice%20hta.csv"); expect(openAs("private/x/a.bin", 'a"\r\nX: y').disposition).not.toMatch(/["\r\n]/); });
});
describe("links written by staff", () => {
  it("a backslash address never leads to another website", () => { for (const h of ["/\\evil.example", "\\\\evil.example", "\\/evil.example", "/\t/evil.example"]) expect(siteHref(h), h).toBe("/"); expect(siteHref("/shop")).toBe("/shop/"); });
  it("cleaned text holds nothing that runs", () => { const h = cleanHtml(`<p onclick="x()">A<script>alert(1)</script><a href="javascript:alert(1)">b</a><a href="//evil.example">c</a><img src=x onerror=alert(1)><svg onload=alert(1)></svg><iframe src="https://evil.example"></iframe></p>`); expect(h).not.toMatch(/script|onclick|onerror|onload|javascript|evil|iframe|svg/); });
  it("page sections refuse running links", () => { for (const href of ["javascript:alert(1)", "//evil.example", "data:text/html,x"]) { let out = ""; try { out = JSON.stringify(parseSections([{ id: "a-1", type: "hero", hidden: false, data: { title: "T", button: { label: "x", href } } }])); } catch { out = ""; } expect(out).not.toContain(href); } });
});
describe("passwords", () => {
  it("refuses the ones people try first", () => { for (const p of ["password123", "Lockshield2026", "1234567890", "aaaaaaaaaaaa", "Admin@12345", "sarahkhan99"]) expect(weakPassword(p, ["Sarah Khan", "sarah@x.test"]), p).toBeTruthy(); });
  it("accepts good ones", () => { for (const p of ["river-copper-window", "k7Hq2mVx9TpL", "blue tent eleven maps"]) expect(weakPassword(p, ["Sarah Khan"]), p).toBeNull(); });
});
describe("error texts", () => {
  it("show our own sentences and hide inner ones", () => { expect([new Error("Choose a file"), new Denied(), new Conflict()].every(sayable)).toBe(true); expect([new TypeError("x"), Object.assign(new Error("connect 10.0.0.5"), { code: "ECONNREFUSED" }), Object.assign(new Error("bucket"), { $metadata: {} }), "text", null].some(sayable)).toBe(false); });
});
