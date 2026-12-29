"use client";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
export type PickerCat = { id: number; name: string; path: string; parentId: number; count: number };
/** Searchable, collapsible category tree replacing the long flat checkbox scroll.
    Semantics preserved: selected ids are submitted as repeated name="cat" hidden inputs,
    exactly like the old checkboxes. Ticking a parent ticks its whole subtree; a parent
    with only some children ticked shows the indeterminate dash. Duplicate-ish category
    names are data, shown as-is with their path so staff can tell them apart. */
export function CategoryPicker({ cats, selected: initial }: { cats: PickerCat[]; selected: number[] }) {
  const [sel, setSel] = useState<Set<number>>(() => new Set(initial));
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);
  const kids = useMemo(() => { const m = new Map<number, PickerCat[]>(); for (const c of cats) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]); return m; }, [cats]);
  const subtree = useMemo(() => { const cache = new Map<number, number[]>(); const walk = (id: number): number[] => cache.get(id) ?? cache.set(id, [id, ...(kids.get(id) ?? []).flatMap((k) => walk(k.id))]).get(id)!; return walk; }, [kids]);
  const [open, setOpen] = useState<Set<number>>(() => { const s = new Set<number>(); for (const id of initial) { let p = byId.get(id)?.parentId ?? 0; while (p) { s.add(p); p = byId.get(p)?.parentId ?? 0; } } return s; });
  const search = q.trim().toLowerCase();
  const match = useMemo(() => search ? new Set(cats.filter((c) => c.name.toLowerCase().includes(search) || c.path.toLowerCase().includes(search)).flatMap((c) => { const out = [c.id]; let p = c.parentId; while (p) { out.push(p); p = byId.get(p)?.parentId ?? 0; } return out; })) : null, [search, cats, byId]);
  const toggle = (id: number, on: boolean) => setSel((prev) => { const n = new Set(prev); for (const x of subtree(id)) on ? n.add(x) : n.delete(x); return n; });
  const state = (id: number): "all" | "some" | "none" => { const ids = subtree(id), n = ids.filter((x) => sel.has(x)).length; return n === 0 ? "none" : n === ids.length ? "all" : "some"; };
  const rows: { c: PickerCat; depth: number }[] = [];
  const walkRows = (parentId: number, depth: number) => { for (const c of kids.get(parentId) ?? []) { if (match && !match.has(c.id)) continue; rows.push({ c, depth }); if (match || open.has(c.id)) walkRows(c.id, depth + 1); } };
  walkRows(0, 0);
  const chips = [...sel].map((id) => byId.get(id)).filter((c): c is PickerCat => !!c).sort((a, b) => a.path.localeCompare(b.path));
  const listRef = useRef<HTMLDivElement>(null);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const boxes = [...(listRef.current?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ?? [])];
    const i = boxes.indexOf(document.activeElement as HTMLInputElement);
    if (i >= 0) { e.preventDefault(); boxes[e.key === "ArrowDown" ? Math.min(boxes.length - 1, i + 1) : Math.max(0, i - 1)]?.focus(); }
  };
  return <div className="grid gap-2">
    {[...sel].map((id) => <input key={id} type="hidden" name="cat" value={id} />)}
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-medium" aria-live="polite">{sel.size} selected</span>
      {sel.size > 0 && <button type="button" onClick={() => setSel(new Set())} className="min-h-9 rounded-full px-2.5 text-sm font-medium text-red hover:bg-redt">Clear all</button>}
    </div>
    {chips.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Selected categories">{chips.map((c) => <li key={c.id}><button type="button" onClick={() => toggle(c.id, false)} aria-label={`Remove ${c.name}`} title={c.path} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-redt px-2.5 py-1 text-sm font-medium text-deep transition-colors hover:bg-grey">{c.name}<X size={14} aria-hidden /></button></li>)}</ul>}
    <label className="relative block">
      <span className="sr-only">Search categories</span>
      <Search size={17} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mut" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search categories…" autoComplete="off" className="input w-full !pl-9" />
    </label>
    <div ref={listRef} role="group" aria-label="Categories" onKeyDown={onKey} className="max-h-64 overflow-y-auto rounded-2xl bg-soft p-1.5">
      {rows.length === 0 && <p className="px-2.5 py-3 text-sm text-mut">No category matches “{q}”.</p>}
      {rows.map(({ c, depth }) => { const st = state(c.id), hasKids = (kids.get(c.id) ?? []).length > 0, expanded = !!match || open.has(c.id);
        return <div key={c.id} className={`flex min-h-9 items-center gap-1 rounded-xl pr-2 transition-colors hover:bg-white ${st === "all" ? "bg-white" : ""}`} style={{ paddingLeft: `${depth * 18 + 4}px` }}>
          {hasKids
            ? <button type="button" aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${c.name}`} onClick={() => setOpen((prev) => { const n = new Set(prev); n.has(c.id) ? n.delete(c.id) : n.add(c.id); return n; })} className="grid size-8 shrink-0 place-items-center rounded-full text-mut hover:bg-soft hover:text-ink">{expanded ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}</button>
            : <span className="size-8 shrink-0" aria-hidden />}
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1">
            <input type="checkbox" className="check shrink-0" checked={st === "all"} ref={(el) => { if (el) el.indeterminate = st === "some"; }} onChange={(e) => toggle(c.id, e.target.checked)} aria-label={c.path} />
            <span className={`min-w-0 truncate text-[.9375rem] ${st !== "none" ? "font-medium" : ""}`} title={c.path}>{c.name}</span>
            {search && <span className="min-w-0 truncate text-xs text-mut">{c.path}</span>}
          </label>
          <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-mut tabular-nums">{c.count}</span>
        </div>; })}
    </div>
    <p className="text-sm text-mut">Ticking a group ticks everything inside it. Use ↑ ↓ to move through the list.</p>
  </div>;
}
