export type ShelfItem = { id: number; top: number; group: number; brand: string | null; ready: 0 | 1 | 2 };
/** The "Featured" order: things people can buy now come first, and neighbours come from different groups and brands. */
export function shelfOrder(items: ShelfItem[]): number[] {
  const by = <K, T>(l: T[], k: (x: T) => K) => { const m = new Map<K, T[]>(); for (const x of l) { const a = m.get(k(x)); if (a) a.push(x); else m.set(k(x), [x]); } return [...m.values()]; };
  /** Takes one from each list in turn until all are empty. */
  const deal = <T,>(lists: T[][]) => { const out: T[] = [], n = Math.max(0, ...lists.map((l) => l.length)); for (let i = 0; i < n; i++) for (const l of lists) if (i < l.length) out.push(l[i]!); return out; };
  const big = <T,>(lists: T[][]) => lists.sort((a, b) => b.length - a.length);
  return ([0, 1, 2] as const).flatMap((r) => deal(big(by(items.filter((x) => x.ready === r), (x) => x.top)).map((top) => deal(big(by(top, (x) => x.group)).map((g) => deal(big(by(g, (x) => x.brand))))))).map((x) => x.id));
}
/** Specification lines some descriptions already hold, such as "Material: ductile iron". Returns them apart from the remaining text. */
export function splitSpecs(html: string): { rows: [string, string][]; rest: string } {
  const rows: [string, string][] = [], plain = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const line = (s: string) => /^([A-Za-z][^:.!?]{1,38}):\s+(\S.{0,160})$/.exec(plain(s)), take = (m: RegExpExecArray | null) => { if (m) rows.push([m[1]!.trim(), m[2]!.trim()]); return !!m; };
  const rest = html.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (all, x: string) => (take(line(x)) ? "" : all)).replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (all, x: string) => { const l = x.split(/<br\s*\/?>/i), keep = l.filter((y) => !take(line(y))); return keep.length === l.length ? all : keep.some((y) => plain(y)) ? `<p>${keep.join("<br />")}</p>` : ""; });
  if (rows.length < 3) return { rows: [], rest: html };
  return { rows, rest: rest.replace(/<ul[^>]*>\s*<\/ul>|<ol[^>]*>\s*<\/ol>/gi, "").replace(/<(p|h[2-4])[^>]*>(?:\s|<\/?(?:strong|b)>)*(?:technical |product |key )?(?:specifications?|details)\s*:?(?:\s|<\/?(?:strong|b)>)*<\/\1>/gi, "").trim() };
}
/** "Class A, B, C, E – Dry Powder (ABC)" reads better as "Dry Powder (ABC)" where space is short. */
export const shortGroup = (name: string) => name.replace(/^Class [^–-]+[–-]\s*/, "").trim() || name;
const COMMON = new Set("fire safety system equipment product supplier uae dubai in the and for of a to how your you choose guide accessorie service class type other conventional addressable".split(" "));
const words = (s: string) => [...new Set(s.toLowerCase().split(/[^a-z0-9]+/).map((w) => w.replace(/s$/, "")).filter((w) => w.length > 1 && !COMMON.has(w)))];
/** The category a guide is about: most of the category's own words must stand in the title. More shared words win, then the larger category. */
export function guideTopic<T extends { name: string; count: number }>(title: string, cats: T[]): T | null {
  const t = new Set(words(title));
  return cats.map((c) => { const w = words(shortGroup(c.name)), hit = w.filter((x) => t.has(x)).length; return { c, hit, part: w.length ? hit / w.length : 0 }; }).filter((x) => x.part > .5).sort((a, b) => b.hit - a.hit || b.part - a.part || b.c.count - a.c.count)[0]?.c ?? null;
}
