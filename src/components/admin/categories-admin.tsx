"use client";
import Link from "@/components/link";
import { Check, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, ExternalLink, FolderInput, FolderPlus, LayoutGrid, MoreHorizontal, Package, Pencil, Search, SquarePen, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { categoryStats, descendantIds, healthOf, HEALTH_LABEL, type Health } from "@/core/categories-admin";
import { slugify } from "@/core/slug";
import { addCategory, moveCategory, removeCategory } from "@/server/actions/content";
import { ActButton, ActForm } from "./act";
import { Chip, Fold, Pad, Panel, type Tone } from "./ui";
import { Select } from "../ui/select";
import { usePop } from "../ui/pop";

export type CatRow = { id: number; name: string; path: string; parentId: number; count: number; direct: number; intro: boolean; answers: number; img: string | null };
type Filter = "all" | "top" | "nointro" | "needsfaqs" | "hasfaqs";
type Sort = "tree" | "name" | "products";
const num = (n: number) => n.toLocaleString("en-US");
const HEALTH_TONE: Record<Health, Tone> = { complete: "g", "missing-intro": "a", "missing-faqs": "n", "missing-both": "a" };

function HealthPill({ c }: { c: CatRow }) {
  const h = healthOf(c);
  return <span className="flex items-center gap-2 whitespace-nowrap">
    <Link href={`/admin/categories/${c.id}/#${c.intro ? "content" : "intro"}`} className="inline-flex min-h-9 items-center hover:underline"><Chip t={HEALTH_LABEL[h]} k={HEALTH_TONE[h]} /></Link>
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
      <span className="min-w-0 flex-1 truncate">{cur ? cur.name : "None, it is a main category"}</span><ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} /></button>
    {open && <div ref={box} popover="manual" className="pop-box overflow-x-hidden">
      <div className="sticky top-0 z-10 bg-white p-1"><span className="flex items-center gap-2 rounded-xl bg-soft px-3"><Search size={17} aria-hidden className="shrink-0 text-mut" />
        <input ref={find} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search parent categories" placeholder="Find a category" autoComplete="off" className="h-10 min-w-0 flex-1 bg-transparent text-[.9375rem] outline-none" /></span></div>
      <ul role="listbox" aria-label={label} className="max-h-72 overflow-y-auto overflow-x-hidden p-1">
        {!flat && item("0", "None, it is a main category", 0)}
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
  const delReason = kids > 0 ? `It has ${kids} ${kids === 1 ? "category" : "categories"} inside. Move or delete those first.` : c.direct > 0 ? `It has ${num(c.direct)} products. Move those first.` : "";
  return <span className="relative block" onKeyDown={keys}>
    <button ref={btn} type="button" aria-haspopup="menu" aria-expanded={open} aria-label={`Actions for ${c.name}`} title="Actions" onClick={() => setOpen(!open)} className="press grid size-10 place-items-center rounded-lg hover:bg-grey"><MoreHorizontal size={18} aria-hidden /></button>
    {open && <div ref={box} popover="manual" className="pop-box p-1.5" role="menu" aria-label={`Actions for ${c.name}`}>
      <Link ref={first} data-menu-item role="menuitem" href={`/admin/categories/${c.id}/`} className={menuCls}><Pencil size={16} aria-hidden />Change</Link>
      <button type="button" data-menu-item role="menuitem" className={menuCls} onClick={() => { close(false); onAddSub(); }}><FolderPlus size={16} aria-hidden />Add a category inside</button>
      <Link data-menu-item role="menuitem" href={`/admin/categories/${c.id}/#content`} className={menuCls}><SquarePen size={16} aria-hidden />Text and questions</Link>
      <Link data-menu-item role="menuitem" href={`/admin/products/?cat=${c.id}`} className={menuCls}><Package size={16} aria-hidden />See its products</Link>
      <a data-menu-item role="menuitem" href={`/product-category/${c.path}/`} target="_blank" rel="noopener" className={menuCls}><ExternalLink size={16} aria-hidden />See it in the shop</a>
      <button type="button" data-menu-item role="menuitem" className={menuCls} onClick={() => { close(false); onMove(); }}><FolderInput size={16} aria-hidden />Move</button>
      <ActButton action={removeCategory.bind(null, c.id)} disabled={!!delReason} label={delReason ? `Delete ${c.name}: ${delReason}` : `Delete ${c.name}`}
        ask={{ title: `Delete “${c.name}”?`, text: "It is empty. Its old web address leads to the category above it.", yes: "Delete category", danger: true }}
        className={`${menuCls} text-bad hover:bg-redt`}><Trash2 size={16} aria-hidden />Delete</ActButton>
      {delReason && <p className="px-3 pt-1 pb-1.5 text-[.8125rem] leading-snug text-mut">{delReason}</p>}
    </div>}
  </span>;
}

function Row({ c, depth, kids, open, toggle, flat, highlight, onAddSub, onMove }: { c: CatRow; depth: number; kids: number; open: boolean; toggle: () => void; flat: boolean; highlight: boolean; onAddSub: () => void; onMove: () => void }) {
  return <li id={`cat-row-${c.id}`} className={`relative border-b border-line last:border-b-0 hover:bg-[#f5f7f8] ${highlight ? "bg-greent" : ""}`}>
    {!flat && depth > 0 && Array.from({ length: depth }, (_, i) => <span key={i} aria-hidden className="absolute top-0 bottom-0 w-px bg-line" style={{ left: `${1.875 + i * 1.25}rem` }} />)}
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 px-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_7rem_11.5rem_auto] sm:px-4" style={{ paddingLeft: flat ? undefined : `${0.75 + depth * 1.25}rem` }}>
      <div className="flex min-w-0 items-center gap-2">
        {kids > 0 && !flat
          ? <button type="button" onClick={toggle} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${c.name}`} className="press grid size-9 shrink-0 place-items-center rounded-lg hover:bg-grey">{open ? <ChevronDown size={17} aria-hidden /> : <ChevronRight size={17} aria-hidden />}</button>
          : <span aria-hidden className="size-9 shrink-0" />}
        {c.img ? <img src={c.img} alt="" loading="lazy" className="size-8 shrink-0 rounded-lg bg-soft object-contain p-0.5 mix-blend-multiply" />
          : <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-soft text-mut"><LayoutGrid size={14} aria-hidden /></span>}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 leading-snug" title={`/${c.path}/`}>
            <Link href={`/admin/categories/${c.id}/`} className={`hover:underline ${depth === 0 && !flat ? "font-semibold" : "font-normal"}`}>{c.name}</Link>
            {kids > 0 && <span className="text-sm whitespace-nowrap text-mut tabular-nums">{kids} inside</span>}
          </p>
          {flat && <p className="truncate text-[.8125rem] leading-snug text-mut">/{c.path}/</p>}
        </div>
      </div>
      <p className="text-right leading-tight tabular-nums" title={kids > 0 ? `${num(c.count)} products with the categories inside, ${num(c.direct)} directly in ${c.name}` : `${num(c.direct)} products directly in ${c.name}`}>
        <span className="font-medium">{num(c.count)}</span>
        {kids > 0 && c.direct !== c.count && <span className="block text-[.8125rem] whitespace-nowrap text-mut">{num(c.direct)} directly</span>}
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
  const openForm = () => { const d = formRef.current?.querySelector("details"); if (d) d.open = true; };
  const addSub = (c: CatRow) => { setParent(String(c.id)); openForm(); formRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 350); };
  const tabs: [Filter, string, number][] = [["all", "All", stats.total], ["top", "Main categories", stats.topLevel], ["nointro", "No intro text", stats.missingIntro], ["needsfaqs", "No questions", stats.needsFaqs], ["hasfaqs", "With questions", stats.withFaqs]];
  return <>
    <div ref={formRef} className="mb-3"><Fold title="Add a category" now="A main one, or one inside another"><Pad className="!pt-4">
      <ActForm action={addCategory} reset onDone={clearForm} className="grid items-start gap-x-4 gap-y-3 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <div className="flex min-w-0 flex-col gap-1.5"><label htmlFor="cat-name" className="text-[.9375rem] font-medium">Name</label><input ref={nameRef} id="cat-name" name="name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-invalid={dupePath ? true : undefined} aria-describedby={dupePath || dupeName.length ? "cat-dupe" : undefined} className={`input ${dupePath ? "border-2 border-bad" : ""}`} /></div>
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Inside</span><ParentPicker rows={rows} kids={kids} roots={roots} value={parent} onChange={setParent} name="parent" label="Inside which category" /></div>
        <div className="flex min-w-0 flex-col gap-1.5"><label htmlFor="cat-slug" className="text-[.9375rem] font-medium">Web address</label><input id="cat-slug" name="slug" value={slugTouched ? slug : effSlug} onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }} placeholder="Made from the name" autoComplete="off" spellCheck={false} className="input" />{newPath && <p className="truncate text-sm text-mut" title={`/product-category/${newPath}/`}>/product-category/{newPath}/</p>}</div>
        <button disabled={!!dupePath || !name.trim()} className="btn btn-red lg:mt-[1.875rem]">Add category</button>
        {(dupePath || dupeName.length > 0) && <p id="cat-dupe" role="alert" className="rounded-lg bg-warnt px-3.5 py-2.5 font-medium text-warn lg:col-span-4">{dupePath ? `“${dupePath.name}” already has this address. Change that one instead.` : `There is already a category “${dupeName[0]!.name}” (${dupeName.map((c) => `/${c.path}/`).join(", ")}). You can add another, but check that you need it.`}</p>}
      </ActForm></Pad></Fold></div>
    <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
      <nav aria-label="Category filter" className="no-bar -mx-3 flex gap-1.5 overflow-x-auto px-3 py-px lg:mx-0 lg:flex-wrap lg:px-0">{tabs.map(([v, l, n]) => <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className={`press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[.9375rem] whitespace-nowrap lg:min-h-10 ${filter === v ? "border-ink bg-ink font-semibold text-white" : "border-line bg-white font-medium hover:border-field"}`}>{l}<span className={`font-normal tabular-nums ${filter === v ? "text-white/80" : "text-mut"}`}>{n}</span></button>)}</nav>
      <div className="flex min-w-0 items-center gap-2 max-lg:w-full"><div className="w-44"><Select label="Sort categories" value={sort} onChange={(v) => setSort(v as Sort)} options={[{ v: "tree", l: "As in the shop" }, { v: "name", l: "Name A–Z" }, { v: "products", l: "Most products" }]} /></div><label className="search-box min-w-0 flex-1 lg:w-64"><Search size={18} aria-hidden className="shrink-0 text-mut" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name" aria-label="Search categories" /></label></div></div>
      <Panel>
        <div className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 border-b border-line bg-soft px-3 text-[.8125rem] font-semibold text-mut sm:grid-cols-[minmax(0,1fr)_7rem_11.5rem_auto] sm:px-4">
          <span className="flex items-center gap-1">Category{!flat && <><button type="button" className="ml-2 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold text-blue hover:underline" onClick={() => setClosed(new Set())}><ChevronsUpDown size={15} aria-hidden />Open all</button><button type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold text-blue hover:underline" onClick={() => setClosed(new Set(parentIds))}><ChevronsDownUp size={15} aria-hidden />Close all</button></>}</span><span className="text-right">Products</span><span className="max-sm:hidden">Text on its page</span><span className="size-10 max-sm:size-0" aria-hidden /></div>
        {list.length
          ? <ul>{list.map(({ c, depth }) => <Row key={c.id} c={c} depth={depth} kids={(kids.get(c.id) ?? []).length} open={!closed.has(c.id)} flat={flat} highlight={c.id === highlight}
              toggle={() => setClosed((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })}
              onAddSub={() => addSub(c)} onMove={() => { setMoving(c); setMoveParent(String(c.parentId || 0)); }} />)}</ul>
          : <div className="px-4 py-6"><p className="font-semibold">No category matches</p>
              <button type="button" className="btn btn-soft mt-3" onClick={() => { setQ(""); setFilter("all"); }}>Show all categories</button></div>}
      </Panel>
    <p className="mt-2.5 text-[.9375rem] text-mut">{flat ? `${list.length} of ${rows.length} categories.` : `${rows.length} categories with ${num(visibleProducts ?? stats.products)} products for sale.`} A product can be in more than one category.</p>
    <dialog ref={dialogRef} aria-labelledby="move-title" className="sheet" onClose={() => setMoving(null)}>
      {moving && <div className="grid gap-4 p-5">
        <div><h2 id="move-title" className="text-lg font-semibold">Move “{moving.name}”</h2>
          <p className="mt-1 text-sm text-mut">Its web address changes, and so do the addresses of the categories inside it. The old addresses lead to the new ones.</p></div>
        <ActForm action={moveCategory.bind(null, moving.id)} onDone={() => setMoving(null)} className="grid gap-4">
          <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Move it inside</span>
            <ParentPicker rows={rows} kids={kids} roots={roots} value={moveParent} onChange={setMoveParent} name="parent" label="New parent category"
              exclude={new Set([moving.id, ...descendantIds(rows, moving.id)])} /></div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-soft" onClick={() => setMoving(null)}>Cancel</button>
            <button disabled={moveParent === String(moving.parentId || 0)} className="btn btn-red flex-1">Move category</button>
          </div>
        </ActForm>
      </div>}
    </dialog>
  </>;
}
