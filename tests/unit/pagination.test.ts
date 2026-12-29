import { describe, expect, it } from "vitest";
import { clampPage, pageHref, pageList, parsePaging, showingRange } from "@/core/paging";

describe("parsePaging", () => {
  it("defaults to page 1 and 25 rows", () => {
    expect(parsePaging({})).toEqual({ page: 1, per: 25 });
    expect(parsePaging({ page: "3", per: "50" })).toEqual({ page: 3, per: 50 });
    expect(parsePaging({ page: "2", per: "100" })).toEqual({ page: 2, per: 100 });
  });
  it("falls back on odd values", () => {
    for (const page of ["0", "-1", "x", "2.5", "", " 2"]) expect(parsePaging({ page }).page).toBe(1);
    for (const per of ["0", "30", "40", "1000", "x", ""]) expect(parsePaging({ per }).per).toBe(25);
  });
});

describe("clampPage", () => {
  it("keeps a page inside the list", () => {
    expect(clampPage(1, 340, 25)).toEqual({ page: 1, pages: 14, skip: 0 });
    expect(clampPage(2, 340, 25)).toEqual({ page: 2, pages: 14, skip: 25 });
    expect(clampPage(14, 340, 25)).toEqual({ page: 14, pages: 14, skip: 325 });
  });
  it("clamps a page past the end to the last page", () => {
    expect(clampPage(99, 340, 25)).toEqual({ page: 14, pages: 14, skip: 325 });
    expect(clampPage(99, 26, 25)).toEqual({ page: 2, pages: 2, skip: 25 });
  });
  it("handles an empty or single-page list", () => {
    expect(clampPage(5, 0, 25)).toEqual({ page: 1, pages: 1, skip: 0 });
    expect(clampPage(5, 25, 25)).toEqual({ page: 1, pages: 1, skip: 0 });
    expect(clampPage(0, 100, 50)).toEqual({ page: 1, pages: 2, skip: 0 });
  });
});

describe("showingRange", () => {
  it("gives the first and last row on a page", () => {
    expect(showingRange(1, 25, 340)).toEqual({ from: 1, to: 25 });
    expect(showingRange(2, 25, 340)).toEqual({ from: 26, to: 50 });
    expect(showingRange(14, 25, 340)).toEqual({ from: 326, to: 340 });
    expect(showingRange(1, 100, 40)).toEqual({ from: 1, to: 40 });
    expect(showingRange(1, 25, 2)).toEqual({ from: 1, to: 2 });
    expect(clampPage(1, 2, 25)).toEqual({ page: 1, pages: 1, skip: 0 });
  });
  it("gives 0-0 for an empty list and clamps past the end", () => {
    expect(showingRange(1, 25, 0)).toEqual({ from: 0, to: 0 });
    expect(showingRange(99, 25, 340)).toEqual({ from: 326, to: 340 });
  });
});

describe("pageHref", () => {
  const base = { view: "table", stage: "Won", month: "2026-12", owner: "u1" };
  it("keeps every filter when the page changes", () => {
    expect(pageHref("/admin/leads/", base, { page: "2" })).toBe("/admin/leads/?view=table&stage=Won&month=2026-12&owner=u1&page=2");
    expect(pageHref("/admin/products/", { q: "valve", need: "price", cat: "7" }, { page: "3", per: "50" })).toBe("/admin/products/?q=valve&need=price&cat=7&page=3&per=50");
  });
  it("drops the page when a filter changes", () => {
    expect(pageHref("/admin/leads/", { ...base, page: "4" }, { stage: "Lost", page: undefined })).toBe("/admin/leads/?view=table&stage=Lost&month=2026-12&owner=u1");
    expect(pageHref("/admin/quotes/", { status: "Sent", q: "marina" }, { status: undefined })).toBe("/admin/quotes/?q=marina");
  });
  it("leaves a bare address bare and encodes values", () => {
    expect(pageHref("/admin/orders/", {})).toBe("/admin/orders/");
    expect(pageHref("/admin/orders/", { q: "a b&c" })).toBe("/admin/orders/?q=a+b%26c");
  });
});

describe("pageList", () => {
  it("shows first, neighbours and last with gaps", () => {
    expect(pageList(1, 14)).toEqual([1, 2, null, 14]);
    expect(pageList(7, 14)).toEqual([1, null, 6, 7, 8, null, 14]);
    expect(pageList(14, 14)).toEqual([1, null, 13, 14]);
    expect(pageList(2, 3)).toEqual([1, 2, 3]);
    expect(pageList(1, 1)).toEqual([1]);
  });
});
