const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function queryWords(q: string): string[] { return [...new Set(fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean))].slice(0, 8); }
export function searchTerms(...fields: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const f of fields) { if (!f) continue;
    for (const chunk of fold(f).split(/\s+/)) {
      const joined = chunk.replace(/[^\p{L}\p{N}]+/gu, "");
      for (const w of [joined, ...queryWords(chunk)]) { if (!w) continue; out.add(w);
        for (const m of w.matchAll(/(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/gu)) out.add(w.slice(m.index)); }
    } }
  return [...out];
}
export function searchFilter(q: string) { const w = queryWords(q); return w.length ? { $and: w.map((x) => ({ terms: { $regex: "^" + x } })) } : {}; }
