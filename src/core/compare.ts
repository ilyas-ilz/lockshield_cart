/** Product compare: at most three products, no duplicates. Pure so it can be unit-tested. */
export const COMPARE_MAX = 3;
export type CompareItem = { id: number; slug: string; name: string; imgKey: string | null };
/** Keep only valid, unique ids, first three win. */
export function sanitizeIds(ids: unknown): number[] {
  if (!Array.isArray(ids)) return [];
  const out: number[] = [];
  for (const x of ids) { const n = typeof x === "string" ? Number(x) : x; if (Number.isInteger(n) && (n as number) > 0 && !out.includes(n as number)) out.push(n as number); if (out.length === COMPARE_MAX) break; }
  return out;
}
/** "12,7,12,abc,9,4" (shareable /compare/?ids=) becomes [12, 7, 9]. */
export const parseCompareIds = (text: string | string[] | undefined | null): number[] =>
  sanitizeIds((Array.isArray(text) ? text.join(",") : text ?? "").split(/[\s,]+/).filter(Boolean));
export type ToggleResult = { ids: number[]; state: "added" | "removed" | "full" };
/** Tap a card's compare button: add it, take it out again, or refuse a fourth. */
export function toggleCompare(ids: number[], id: number): ToggleResult {
  const clean = sanitizeIds(ids);
  if (clean.includes(id)) return { ids: clean.filter((x) => x !== id), state: "removed" };
  if (clean.length >= COMPARE_MAX) return { ids: clean, state: "full" };
  return { ids: [...clean, id], state: "added" };
}
export const compareHref = (ids: number[]) => `/compare/?ids=${sanitizeIds(ids).join(",")}`;
/** Spec keys across the compared products, in first-seen order, case-insensitive dedupe. */
export function specKeys(all: [string, string][][]): string[] {
  const seen = new Map<string, string>();
  for (const rows of all) for (const [k] of rows) { const key = k.trim(); if (key && !seen.has(key.toLowerCase())) seen.set(key.toLowerCase(), key); }
  return [...seen.values()];
}
export const specValue = (rows: [string, string][], key: string): string | null =>
  rows.find(([k]) => k.trim().toLowerCase() === key.trim().toLowerCase())?.[1]?.trim() || null;
/** A row differs when the shown values are not all the same (missing counts as its own value). */
export const rowDiffers = (values: (string | null)[]) => new Set(values.map((v) => (v ?? "").trim().toLowerCase())).size > 1;
