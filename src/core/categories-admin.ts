export type CatLike = { id: number; parentId: number; path: string; slug?: string; intro: boolean; answers: number; count: number };
export type Health = "complete" | "missing-intro" | "missing-faqs" | "missing-both";
/** One content-health state per category, so a row needs one pill, not two stacked badges. */
export const healthOf = (c: Pick<CatLike, "intro" | "answers">): Health => c.intro && c.answers > 0 ? "complete" : !c.intro && c.answers === 0 ? "missing-both" : !c.intro ? "missing-intro" : "missing-faqs";
export const HEALTH_LABEL: Record<Health, string> = { complete: "Complete", "missing-intro": "Missing intro", "missing-faqs": "Missing FAQs", "missing-both": "Missing both" };
/** Roots are parentId 0 or a parent that no longer exists. Product total sums roots only:
    a parent count already includes its subcategories, so summing every row double-counts. */
export function categoryStats<T extends CatLike>(rows: T[]) {
  const ids = new Set(rows.map((c) => c.id)), roots = rows.filter((c) => !c.parentId || !ids.has(c.parentId));
  return { total: rows.length, topLevel: roots.length, products: roots.reduce((s, c) => s + c.count, 0), missingIntro: rows.filter((c) => !c.intro).length, withFaqs: rows.filter((c) => c.answers > 0).length, needsFaqs: rows.filter((c) => c.answers === 0).length };
}
export function descendantIds<T extends Pick<CatLike, "id" | "parentId">>(rows: T[], id: number): Set<number> {
  const out = new Set<number>(); let grew = true;
  while (grew) { grew = false; for (const c of rows) if ((c.parentId === id || out.has(c.parentId)) && !out.has(c.id)) { out.add(c.id); grew = true; } }
  return out;
}
/** Moving a category rewrites its path and every descendant path. Returns old→new pairs
    (for 301 redirects) or an error string. Slug of the moved category itself never changes. */
export function movePlan<T extends CatLike>(rows: T[], id: number, newParentId: number): { moves: { id: number; from: string; to: string }[] } | { error: string } {
  const c = rows.find((x) => x.id === id); if (!c) return { error: "Category not found" };
  if (newParentId === c.parentId) return { error: "It is already there" };
  if (newParentId === id || descendantIds(rows, id).has(newParentId)) return { error: "A category cannot go inside itself or its own subcategories" };
  const parent = newParentId ? rows.find((x) => x.id === newParentId) : undefined;
  if (newParentId && !parent) return { error: "Choose the parent again" };
  const slug = c.slug ?? c.path.split("/").pop()!, base = parent ? `${parent.path}/${slug}` : slug;
  const taken = new Set(rows.filter((x) => x.id !== id && !descendantIds(rows, id).has(x.id)).map((x) => x.path));
  const moves = rows.filter((x) => x.id === id || descendantIds(rows, id).has(x.id)).map((x) => ({ id: x.id, from: x.path, to: base + x.path.slice(c.path.length) }));
  if (moves.some((m) => taken.has(m.to))) return { error: "A category already exists at the new address" };
  return { moves };
}
