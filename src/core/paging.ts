export type PagePath = { base: string[]; page: number } | { redirect: string } | null;
/** Splits ".../page/3" from a path. Page 1 has only one address, so /page/1 is sent to it. */
export function parsePagePath(path: string[]): PagePath {
  const i = path.length - 2;
  if (i < 0 || path[i] !== "page") return path.includes("page") ? null : { base: path, page: 1 };
  const base = path.slice(0, i), n = path[i + 1]!;
  if (!/^[1-9]\d{0,4}$/.test(n) || base.includes("page")) return null;
  return n === "1" ? { redirect: base.join("/") } : { base, page: Number(n) };
}
export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
/** Reads ?page= and ?per= for admin lists. Anything odd falls back to page 1, 25 rows. */
export function parsePaging(p: { page?: string; per?: string }): { page: number; per: PageSize } {
  const per = PAGE_SIZES.find((n) => String(n) === p.per) ?? 25;
  return { page: p.page && /^[1-9]\d{0,6}$/.test(p.page) ? Number(p.page) : 1, per };
}
/** Keeps a page inside the list, so ?page=99 shows the last page instead of an empty one. */
export function clampPage(page: number, total: number, per: number): { page: number; pages: number; skip: number } {
  const pages = Math.max(1, Math.ceil(total / per)), kept = Math.min(Math.max(1, page), pages);
  return { page: kept, pages, skip: (kept - 1) * per };
}
/** First and last row numbers on a page, for "Showing 1–25 of 340". Empty list gives 0–0. */
export function showingRange(page: number, per: number, total: number): { from: number; to: number } {
  if (!total) return { from: 0, to: 0 };
  const { skip } = clampPage(page, total, per);
  return { from: skip + 1, to: Math.min(total, skip + per) };
}
/** Builds a list address keeping every filter, with overrides applied. An override of undefined removes that filter, so changing a filter also drops the old page number. */
export function pageHref(base: string, params: Record<string, string | undefined>, over: Record<string, string | undefined> = {}): string {
  const n = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, ...over })) if (v) n.set(k, v);
  return `${base}${n.size ? "?" + n : ""}`;
}
/** Page numbers to show, with null where numbers are skipped. */
export function pageList(page: number, pages: number): (number | null)[] {
  const keep = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  return keep.flatMap((n, i) => (i && n - keep[i - 1]! > 1 ? (n - keep[i - 1]! === 2 ? [n - 1, n] : [null, n]) : [n]));
}
/** Search parameters with one value each: `?q=a&q=b` counts as `q=a`. */
export const one = (p: Record<string, string | string[] | undefined>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
