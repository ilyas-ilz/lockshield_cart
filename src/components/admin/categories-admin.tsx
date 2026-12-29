"use client";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, ExternalLink, FolderInput, FolderPlus, LayoutGrid, MoreHorizontal, Package, Pencil, Search, SquarePen, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { categoryStats, descendantIds, healthOf, HEALTH_LABEL, type Health } from "@/core/categories-admin";
import { slugify } from "@/core/slug";
import { addCategory, moveCategory, removeCategory } from "@/server/actions/content";
import { ActButton, ActForm } from "./act";
import { Pad, Panel } from "./ui";
import { Select } from "../ui/select";
import { usePop } from "../ui/pop";

export type CatRow = { id: number; name: string; path: string; parentId: number; count: number; direct: number; intro: boolean; answers: number; img: string | null };
type Filter = "all" | "top" | "nointro" | "needsfaqs" | "hasfaqs";
type Sort = "tree" | "name" | "products";
const num = (n: number) => n.toLocaleString("en-US");
const HEALTH_CLS: Record<Health, string> = { complete: "bg-greent text-green", "missing-intro": "bg-warnt text-warn", "missing-faqs": "bg-bluet text-blue", "missing-both": "bg-redt text-bad" };

function HealthPill({ c }: { c: CatRow }) {
  const h = healthOf(c);
  return <span className="flex items-center gap-2 whitespace-nowrap">
    <Link href={`/admin/categories/${c.id}/#${c.intro ? "content" : "intro"}`} title={h === "complete" ? "Intro and FAQs written — open content" : "Open the editor at the missing part"} className={`inline-flex min-w-28 items-center justify-center rounded-full px-2.5 py-0.5 text-[.8125rem] font-semibold hover:underline ${HEALTH_CLS[h]}`}>{HEALTH_LABEL[h]}</Link>
    <span className="text-[.8125rem] text-mut tabular-nums">{c.answers} {c.answers === 1 ? "FAQ" : "FAQs"}</span>
  </span>;
}

/** Parent picker: indented tree, vertical scroll only, paths shown only while searching. */
function ParentPicker({ rows, kids, roots, value, onChange, exclude, name, label }: { rows: CatRow[]; kids: Map<number, CatRow[]>; roots: CatRow[]; value: string; onChange: (v: string) => void; exclude?: Set<number>; name?: string; label: string }) {
  const { btn, box, open, setOpen, close } = usePop(320);
  const [q, setQ] = useState("");
  const find = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { setQ(""); if (innerWidth >= 640) find.current?.focus({ preventScroll: true }); } }, [open]);
  const cur = rows.find((c) => String(c.id) === value);
  const w = q.trim().toLowerCase();
  const flat = w ? rows.filter((c) => !exclude?.has(c.id) && (c.name.toLowerCase().includes(w) || c.path.toLowerCase().includes(w))) : null;
  const tree: { c: CatRow; depth: number }[] = [];
  const walk = (l: CatRow[], d: number) => { for (const c of l) { if (exclude?.has(c.id)) continue; tree.push({ c, depth: d }); walk(kids.get(c.id) ?? [], d + 1); } };
  if (!flat) walk(roots, 0);
  const pick = (v: string) => { onChange(v); close(); };
  const item = (v: string, text: string, depth: number, sub?: string) => <li key={v} role="option" aria-selected={value === v} onClick={() => pick(v)}
    className={`relative flex min-h-10 cursor-pointer items-center gap-2 rounded-xl py-1.5 pr-3 text-[.9375rem] leading-snug ${value === v ? "bg-redt font-semibold text-red" : "hover:bg-soft"}`} style={{ paddingLeft: `${0.75 + depth * 1.1}rem` }}>
    <span className="min-w-0 flex-1"><span className="block truncate">{text}</span>{sub && <span className="block truncate text-xs font-normal text-mut">/{sub}/</span>}</span>
    {value === v && <Check size={17} aria-hidden className="shrink-0" />}</li>;
  return <span className="relative block min-w-0" onKeyDown={(e) => { if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); close(); } }}>
    {name && <input type="hidden" name={name} value={value} />}
    <button ref={btn} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)} className={`input relative flex items-center gap-2 text-left ${open ? "!border-ink" : ""}`}>
      <span className="min-w-0 flex-1 truncate">{cur ? cur.name : "No parent (top level)"}</span><ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} /></button>
    {open && <div ref={box} popover="manual" className="pop-box overflow-x-hidden">
      <div className="sticky top-0 z-10 bg-white p-1"><span className="flex items-center gap-2 rounded-xl bg-soft px-3"><Search size={17} aria-hidden className="shrink-0 text-mut" />
        <input ref={find} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search parent categories" placeholder="Search categories…" autoComplete="off" className="h-10 min-w-0 flex-1 bg-transparent text-[.9375rem] outline-none" /></span></div>
      <ul role="listbox" aria-label={label} className="max-h-72 overflow-y-auto overflow-x-hidden p-1">
        {!flat && item("0", "No parent (top level)", 0)}
        {flat ? flat.map((c) => item(String(c.id), c.name, 0, c.path)) : tree.map(({ c, depth }) => item(String(c.id), c.name, depth))}
        {flat && !flat.length && <li className="px-3 py-2.5 text-mut">Nothing found</li>}
      </ul></div>}
  </span>;
}

const menuCls = "flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[.9375rem] font-medium hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50";
function RowMenu({ c, kids, onAddSub, onMove }: { c: CatRow; kids: number; onAddSub: () => void; onMove: () => void }) {
  const { btn, box, open, setOpen, close } = usePop(250);
  const first = useRef<HTMLAnchorElement>(null);
  useEffect(() => { if (open) first.current?.focus({ preventScroll: true }); }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(box.current?.querySelectorAll<HTMLElement>("[data-menu-item]:not(:disabled)") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const delReason = kids > 0 ? `Has ${kids} ${kids === 1 ? "subcategory" : "subcategories"} — move or remove them first` : c.direct > 0 ? `Has ${num(c.direct)} products — move them first` : "";
  return <span className="relative block" onKeyDown={keys}>
    <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${c.name}`} title="Actions" onClick={() => setOpen(!open)} className="press grid size-9 place-items-center rounded-full border border-line bg-white hover:bg-soft"><MoreHorizontal size={18} aria-hidden /></button>
    {open && <div ref={box} popover="manual" className="pop-box p-1.5" role="menu" aria-label={`Actions for ${c.name}`}>
      <Link ref={first} data-menu-item role="menuitem" href={`/admin/categories/${c.id}/`} className={menuCls}><Pencil size={16} aria-hidden />Edit category</Link>
      <button type="button" data-menu-item role="menuitem" className={menuCls} onClick={() => { close(false); onAddSub(); }}><FolderPlus size={16} aria-hidden />Add subcategory</button>
      <Link data-menu-item role="menuitem" href={`/admin/categories/${c.id}/#content`} className={menuCls}><SquarePen size={16} aria-hidden />Manage intro &amp; FAQs</Link>
      <Link data-menu-item role="menuitem" href={`/admin/products/?cat=${c.id}`} className={menuCls}><Package size={16} aria-hidden />View products</Link>
      <a data-menu-item role="menuitem" href={`/product-category/${c.path}/`} target="_blank" rel="noopener" className={menuCls}><ExternalLink size={16} aria-hidden />View on site</a>
      <button type="button" data-menu-item role="menuitem" className={menuCls} onClick={() => { close(false); onMove(); }}><FolderInput size={16} aria-hidden />Move category</button>
      <ActButton action={removeCategory.bind(null, c.id)} disabled={!!delReason} label={delReason ? `Delete ${c.name}: ${delReason}` : `Delete ${c.name}`}
        ask={{ title: `Delete “${c.name}”?`, text: "It is empty. Its old address will redirect to the level above.", yes: "Delete category", danger: true }}
        className={`${menuCls} text-bad hover:bg-redt`}><Trash2 size={16} aria-hidden />Delete category</ActButton>
      {delReason && <p className="px-3 pt-1 pb-1.5 text-[.8125rem] leading-snug text-mut">{delReason}</p>}
    </div>}
  </span>;
}

function Row({ c, depth, kids, open, toggle, flat, highlight, onAddSub, onMove }: { c: CatRow; depth: number; kids: number; open: boolean; toggle: () => void; flat: boolean; highlight: boolean; onAddSub: () => void; onMove: () => void }) {
  return <li id={`cat-row-${c.id}`} className={`relative border-b border-line last:border-b-0 hover:bg-soft/60 ${highlight ? "bg-redt/60 shadow-[inset_3px_0_0_var(--color-red)]" : ""}`}>
    {!flat && depth > 0 && Array.from({ length: depth }, (_, i) => <span key={i} aria-hidden className="absolute top-0 bottom-0 w-px bg-line" style={{ left: `${1.875 + i * 1.25}rem` }} />)}
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_7rem_11.5rem_auto] sm:px-4" style={{ paddingLeft: flat ? undefined : `${0.75 + depth * 1.25}rem` }}>
      <div className="flex min-w-0 items-center gap-2">
        {kids > 0 && !flat
          ? <button type="button" onClick={toggle} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${c.name}`} className="press grid size-9 shrink-0 place-items-center rounded-full hover:bg-[#e2e4e9]">{open ? <ChevronDown size={17} aria-hidden /> : <ChevronRight size={17} aria-hidden />}</button>
          : <span aria-hidden className="size-9 shrink-0" />}
        {c.img ? <img src={c.img} alt="" loading="lazy" className="size-8 shrink-0 rounded-lg bg-soft object-contain p-0.5 mix-blend-multiply" />
          : <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-soft text-mut"><LayoutGrid size={14} aria-hidden /></span>}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 leading-snug" title={`/${c.path}/`}>
            <Link href={`/admin/categories/${c.id}/`} className={`hover:underline ${depth === 0 && !flat ? "font-semibold" : "font-normal"}`}>{c.name}</Link>
            {kids > 0 && <span className="text-xs whitespace-nowrap text-mut tabular-nums">{kids} {kids === 1 ? "subcategory" : "subcategories"}</span>}
          </p>
          {flat && <p className="truncate text-[.8125rem] leading-snug text-mut">/{c.path}/</p>}
        </div>
      </div>
      <p className="text-right leading-tight tabular-nums" title={kids > 0 ? `${num(c.count)} products including subcategories · ${num(c.direct)} directly in ${c.name}` : `${num(c.direct)} products directly in ${c.name}`}>
        <span className="font-medium">{num(c.count)}</span>
        <span className="block text-[.75rem] whitespace-nowrap text-mut">{kids > 0 ? `${num(c.direct)} direct` : "direct"}</span>
      </p>
      <div className="max-sm:col-span-2 max-sm:pl-10"><HealthPill c={c} /></div>
      <div className="max-sm:col-start-3 max-sm:row-start-1"><RowMenu c={c} kids={kids} onAddSub={onAddSub} onMove={onMove} /></div>
    </div>
  </li>;
}

export function CategoriesAdmin({ rows, highlight, visibleProducts }: { rows: CatRow[]; highlight?: number; visibleProducts?: number }) {
  const [q, setQ] = useState(""), [filter, setFilter] = useState<Filter>("all"), [sort, setSort] = useState<Sort>("tree"), [closed, setClosed] = useState<Set<number>>(new Set());
  const [name, setName] = useState(""), [slug, setSlug] = useState(""), [slugTouched, setSlugTouched] = useState(false), [parent, setParent] = useState("0");
  const [moving, setMoving] = useState<CatRow | null>(null), [moveParent, setMoveParent] = useState("0");
  const nameRef = useRef<HTMLInputElement>(null), formRef = useRef<HTMLDivElement>(null), dialogRef = useRef<HTMLDialogElement>(null);
  const kids = useMemo(() => { const m = new Map<number, CatRow[]>(); for (const c of rows) { const a = m.get(c.parentId) ?? []; a.push(c); m.set(c.parentId, a); } return m; }, [rows]);
  const ids = useMemo(() => new Set(rows.map((c) => c.id)), [rows]);
  const roots = useMemo(() => rows.filter((c) => !c.parentId || !ids.has(c.parentId)), [rows, ids]);
  const stats = categoryStats(rows);
  useEffect(() => { if (highlight) document.getElementById(`cat-row-${highlight}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [highlight]);
  useEffect(() => { const d = dialogRef.current; if (moving && d && !d.open) d.showModal(); if (!moving && d?.open) d.close(); }, [moving]);
  const flat = sort !== "tree" || q.trim() !== "" || filter !== "all";
  const shown = useMemo(() => {
    const w = q.trim().toLowerCase();
    let l = rows.filter((c) => (!w || c.name.toLowerCase().includes(w) || c.path.toLowerCase().includes(w)) &&
      (filter === "all" || (filter === "top" && (!c.parentId || !ids.has(c.parentId))) || (filter === "nointro" && !c.intro) || (filter === "needsfaqs" && c.answers === 0) || (filter === "hasfaqs" && c.answers > 0)));
    if (sort === "name") l = [...l].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "products") l = [...l].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return l;
  }, [rows, q, filter, sort, ids]);
  const tree: { c: CatRow; depth: number }[] = [];
  const walk = (l: CatRow[], d: number) => { for (const c of l) { tree.push({ c, depth: d }); if (!closed.has(c.id)) walk(kids.get(c.id) ?? [], d + 1); } };
  if (!flat) walk(roots, 0);
  const list = flat ? shown.map((c) => ({ c, depth: 0 })) : tree;
  const parentIds = rows.filter((c) => kids.has(c.id)).map((c) => c.id);
  const parentRow = rows.find((c) => String(c.id) === parent);
  const effSlug = slugTouched ? slugify(slug) : slugify(name);
  const newPath = effSlug ? (parentRow ? `${parentRow.path}/${effSlug}` : effSlug) : "";
  const dupePath = newPath ? rows.find((c) => c.path === newPath) : undefined;
  const dupeName = name.trim() ? rows.filter((c) => c.name.toLowerCase() === name.trim().toLowerCase() && c !== dupePath) : [];
  const clearForm = () => { setName(""); setSlug(""); setSlugTouched(false); setParent("0"); };
  const addSub = (c: CatRow) => { setParent(String(c.id)); formRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 350); };
  const chips: { l: string; v: string; f: Filter; s?: Sort }[] = [
    { l: "Categories", v: `${num(stats.total)} · ${stats.topLevel} top level`, f: "all" },
    { l: "Visible products (each once)", v: num(visibleProducts ?? stats.products), f: "all", s: "products" },
    { l: "Missing intro", v: num(stats.missingIntro), f: "nointro" },
    { l: "With FAQs", v: num(stats.withFaqs), f: "hasfaqs" },
    { l: "Needs FAQs", v: num(stats.needsFaqs), f: "needsfaqs" },
  ];
  const tabs: [Filter, string, number][] = [["all", "All", stats.total], ["top", "Top level", stats.topLevel], ["nointro", "Missing intro", stats.missingIntro], ["needsfaqs", "Needs FAQs", stats.needsFaqs], ["hasfaqs", "Has FAQs", stats.withFaqs]];
  return <>
    <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Category summary — tap to filter">
      {chips.map((ch) => <button key={ch.l} type="button" aria-pressed={filter === ch.f && ch.f !== "all"} onClick={() => { setFilter(ch.f); if (ch.s) setSort(ch.s); }}
        className={`press inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-[.9375rem] ${filter === ch.f && ch.f !== "all" ? "border-ink bg-[#e2e4e9] font-semibold" : "border-line bg-white hover:bg-soft"}`}>
        <span className="text-mut">{ch.l}</span><span className="font-semibold tabular-nums">{ch.v}</span></button>)}
    </div>
    <div className="grid items-start gap-3 xl:grid-cols-[1.9fr_1fr]">
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5 sm:px-4">
          <label className="flex min-w-44 flex-1 items-center gap-2 rounded-full bg-soft px-3.5"><Search size={16} aria-hidden className="shrink-0 text-mut" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or path…" aria-label="Search categories" className="h-10 min-w-0 flex-1 bg-transparent text-[.9375rem] outline-none" /></label>
          <div className="w-44"><Select label="Sort categories" value={sort} onChange={(v) => setSort(v as Sort)} options={[{ v: "tree", l: "Tree order" }, { v: "name", l: "Name A–Z" }, { v: "products", l: "Products high–low" }]} /></div>
          {!flat && <span className="flex gap-1">
            <button type="button" title="Expand all" aria-label="Expand all categories" className="press grid size-10 place-items-center rounded-full hover:bg-soft" onClick={() => setClosed(new Set())}><ChevronsUpDown size={18} aria-hidden /></button>
            <button type="button" title="Collapse all" aria-label="Collapse all categories" className="press grid size-10 place-items-center rounded-full hover:bg-soft" onClick={() => setClosed(new Set(parentIds))}><ChevronsDownUp size={18} aria-hidden /></button></span>}
        </div>
        <nav aria-label="Category filter" className="no-bar flex gap-1 overflow-x-auto border-b border-line px-3 py-2 sm:px-4">
          {tabs.map(([v, l, n]) => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={`press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[.9375rem] whitespace-nowrap ${filter === v ? "bg-[#e2e4e9] font-semibold" : "font-medium text-[#4a4d55] hover:bg-soft"}`}>{l}<span className="font-normal text-mut tabular-nums">{n}</span></button>)}
        </nav>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 px-3 pt-2.5 pb-1 text-sm text-mut sm:grid-cols-[minmax(0,1fr)_7rem_11.5rem_auto] sm:px-4">
          <span>Category</span><span className="text-right" title="Including subcategories, with the direct count under it">Products</span><span className="max-sm:hidden">Content</span><span className="sr-only">Actions</span></div>
        {list.length
          ? <ul>{list.map(({ c, depth }) => <Row key={c.id} c={c} depth={depth} kids={(kids.get(c.id) ?? []).length} open={!closed.has(c.id)} flat={flat} highlight={c.id === highlight}
              toggle={() => setClosed((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
              onAddSub={() => addSub(c)} onMove={() => { setMoving(c); setMoveParent(String(c.parentId || 0)); }} />)}</ul>
          : <div className="px-4 py-8 text-center"><p className="font-medium">No categories match</p><p className="mt-1 text-sm text-mut">Try another search, or clear the filter.</p>
              <button type="button" className="btn btn-soft mt-3" onClick={() => { setQ(""); setFilter("all"); }}>Clear search and filter</button></div>}
        <p className="px-4 py-2.5 text-sm text-mut tabular-nums">Showing {list.length} of {rows.length} categories{flat ? "" : " · collapsed branches hidden"} · row counts are visible products including subcategories (a product in two top-level categories counts in both rows, but once in the visible-products total; hidden products excluded)</p>
      </Panel>
      <div ref={formRef} className="xl:sticky xl:top-4">
        <Panel title="Add a category"><Pad>
          <ActForm action={addCategory} reset onDone={clearForm} className="grid gap-4">
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="cat-name" className="text-[.9375rem] font-medium">Category Name <span aria-hidden className="text-bad">*</span></label>
              <input ref={nameRef} id="cat-name" name="name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter category name…"
                aria-invalid={dupePath ? true : undefined} aria-describedby={dupePath || dupeName.length ? "cat-dupe" : undefined} className={`input ${dupePath ? "border-2 border-bad" : ""}`} />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-[.9375rem] font-medium">Parent Category</span>
              <ParentPicker rows={rows} kids={kids} roots={roots} value={parent} onChange={setParent} name="parent" label="Parent category" />
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <label htmlFor="cat-slug" className="text-[.9375rem] font-medium">URL Slug</label>
              <input id="cat-slug" name="slug" value={slugTouched ? slug : effSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} placeholder="auto-generated-from-name" autoComplete="off" spellCheck={false} className="input" />
              {newPath && <p className="truncate text-sm text-mut" title={`/product-category/${newPath}/`}>Address: <span className="font-medium text-ink">/product-category/{newPath}/</span></p>}
            </div>
            {(dupePath || dupeName.length > 0) && <p id="cat-dupe" role="alert" className="rounded-xl bg-warnt px-3.5 py-2.5 text-sm font-medium text-warn">
              {dupePath ? `“${dupePath.name}” already exists at this address. Edit it instead of adding again.` : `A category named “${dupeName[0]!.name}” already exists (${dupeName.map((c) => `/${c.path}/`).join(", ")}). Adding another is allowed, but check it is not a duplicate.`}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn btn-soft" onClick={clearForm}>Cancel</button>
              <button disabled={!!dupePath || !name.trim()} title={!name.trim() ? "Type a category name first" : dupePath ? "That address already exists" : undefined} className="btn btn-red flex-1 whitespace-nowrap disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-soft disabled:font-medium disabled:text-mut disabled:opacity-100">Create Category</button>
            </div>
            {!name.trim() && <p className="text-sm text-mut">Type a category name to enable Create.</p>}
          </ActForm>
        </Pad></Panel>
      </div>
    </div>
    <dialog ref={dialogRef} aria-labelledby="move-title" className="sheet" onClose={() => setMoving(null)}>
      {moving && <div className="grid gap-4 p-5">
        <div><h2 id="move-title" className="text-lg font-semibold">Move “{moving.name}”</h2>
          <p className="mt-1 text-sm text-mut">Its address and every subcategory address change. Old addresses redirect (301) to the new ones, so Google links keep working.</p></div>
        <ActForm action={moveCategory.bind(null, moving.id)} onDone={() => setMoving(null)} className="grid gap-4">
          <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">New Parent Category</span>
            <ParentPicker rows={rows} kids={kids} roots={roots} value={moveParent} onChange={setMoveParent} name="parent" label="New parent category"
              exclude={new Set([moving.id, ...descendantIds(rows, moving.id)])} /></div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-soft" onClick={() => setMoving(null)}>Cancel</button>
            <button disabled={moveParent === String(moving.parentId || 0)} title={moveParent === String(moving.parentId || 0) ? "Choose a different parent first" : undefined} className="btn btn-red flex-1 whitespace-nowrap disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-soft disabled:font-medium disabled:text-mut disabled:opacity-100">Move category</button>
          </div>
        </ActForm>
      </div>}
    </dialog>
  </>;
}
