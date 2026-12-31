"use client";
import Link from "@/components/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, useTransition } from "react";
import { LayoutGrid, List } from "lucide-react";
import { pageList } from "@/core/paging";
import { parseView } from "@/core/list-filters";
import { SortPick } from "./sort-pick";
type Nav = { go: (href: string) => void; busy: boolean; pending: string; view: "grid" | "list"; setView: (v: "grid" | "list") => void };
const Go = createContext<Nav>({ go: () => {}, busy: false, pending: "", view: "grid", setView: () => {} });
export const useGo = () => useContext(Go).go;
export const useListing = () => useContext(Go);
/** Category, sort and page changes keep the header, title, sidebar and sort bar on screen.
    Only the product area dims with a progress bar and shimmer until the next list arrives, so the
    page never blanks into a full skeleton and nothing jumps. Scroll position is kept;
    pagination scrolls back to the top of the grid itself. First load is plain server HTML. */
/* Stored category pages arrive almost instantly, so the transition alone ends
   before the loading animation ever paints. Keep it visible for a short minimum
   (visual only — the fetch itself is never delayed). Module state survives the
   page remount on navigation, so the new page still shows the tail of it. */
let navAt = 0, navHref = "";
const MIN_SHOW = 650;
const fresh = () => navAt > 0 && Date.now() - navAt < MIN_SHOW;
export function Listing({ children }: { children: React.ReactNode }) {
  const router = useRouter(), [transBusy, start] = useTransition();
  const [pending, setPending] = useState(() => (fresh() ? navHref : "")), [showing, setShowing] = useState(fresh);
  const [view, setViewState] = useState<"grid" | "list">("grid");
  useEffect(() => { setViewState(parseView(localStorage.getItem("lsc-view"))); }, []);
  const setView = (v: "grid" | "list") => { setViewState(v); try { localStorage.setItem("lsc-view", v); } catch {} };
  const busy = transBusy || showing;
  useEffect(() => {
    if (!showing || transBusy) return;
    const t = setTimeout(() => { navAt = 0; navHref = ""; setShowing(false); setPending(""); }, Math.max(0, MIN_SHOW - (Date.now() - navAt)));
    return () => clearTimeout(t);
  }, [showing, transBusy]);
  useEffect(() => { const onPop = () => { navAt = Date.now(); navHref = ""; setShowing(true); }; window.addEventListener("popstate", onPop); return () => window.removeEventListener("popstate", onPop); }, []);
  const go = (h: string) => { if (h === pending && busy) return; navAt = Date.now(); navHref = h; setPending(h); setShowing(true); start(() => router.push(h, { scroll: false })); };
  return <Go value={{ go, busy, pending, view, setView }}><div aria-busy={busy || undefined} data-view={view}>{children}</div></Go>;
}
/** Wraps only the product grid (+ pagination). While the next list loads the old products
    stay in place, dimmed and inert, so layout height and scroll never shift. */
export function PendingArea({ children }: { children: React.ReactNode }) {
  const { busy } = useListing(), [arrived, setArrived] = useState(false), was = useRef(false);
  useEffect(() => { if (busy) { was.current = true; setArrived(false); } else if (was.current) { was.current = false; setArrived(true); const t = setTimeout(() => setArrived(false), 750); return () => clearTimeout(t); } }, [busy]);
  return <div id="products-top" className="relative scroll-mt-4"><div aria-hidden={busy || undefined} inert={busy || undefined} className={`transition-opacity duration-200 ${busy ? "grid-pending pointer-events-none" : arrived ? "grid-arrive" : ""}`}>{children}</div>{busy && <><span aria-hidden className="load-track"><span className="load-bar" /></span><span aria-hidden className="load-dots"><i /><i /><i /></span><span role="status" className="sr-only">Loading products</span></>}</div>;
}
export const GridSkeleton = () => <div aria-busy="true"><p role="status" className="sr-only">Loading products</p><div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-3.5 lg:gap-y-5 xl:grid-cols-5">{Array.from({ length: 12 }, (_, i) => <div key={i} className="flex flex-col gap-2.5"><div className="sk aspect-square !rounded-card" /><div className="sk h-5 w-1/2" /><div className="sk h-4 w-11/12" /><div className="sk h-4 w-2/3" /></div>)}</div></div>;
const plain = (e: React.MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
/** A real Next link. Every filter and page number on screen is its own list, so none is fetched before someone asks for it. A plain click is
    routed through the listing transition instead of a full page load. `toGrid` scrolls
    to the top of the product grid (pagination), other clicks keep the scroll position. */
export function GoLink({ href, children, toGrid, ...p }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; toGrid?: boolean }) {
  const { go, pending } = useListing(), mine = pending === href;
  return <Link {...p} href={href} aria-busy={mine || undefined} onClick={(e) => { if (plain(e)) { e.preventDefault(); if (toGrid) document.getElementById("products-top")?.scrollIntoView({ block: "start" }); go(href); } }}>{children}{mine && <span aria-hidden className="ml-1.5 inline-block size-3 shrink-0 animate-spin rounded-full border-2 border-current/30 border-t-current align-[-1px]" />}</Link>;
}

/** Grid/list toggle + "Showing X-Y of Z" + sort, like the reference toolbar. View is
    remembered on the device; sort stays in the URL so links keep working. */
export function Toolbar({ from, to, total, sort, sortFilter }: { from: number; to: number; total: number; sort: string; sortFilter?: string }) {
  const { view, setView } = useListing();
  const btn = (v: "grid" | "list", label: string, Icon: typeof LayoutGrid) => (
    <button type="button" aria-pressed={view === v} aria-label={label} title={label} onClick={() => setView(v)}
      className={`press grid size-11 place-items-center rounded-lg transition-colors duration-150 ${view === v ? "bg-red text-white" : "text-mut hover:bg-soft hover:text-ink"}`}><Icon size={19} aria-hidden /></button>);
  return <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
    <div className="flex rounded-xl border border-line bg-white p-0.5" role="group" aria-label="Product layout">{btn("grid", "Grid view", LayoutGrid)}{btn("list", "List view", List)}</div>
    <p role="status" className="text-[.9375rem] text-mut">Showing <strong className="font-semibold text-ink">{total ? `${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")}` : "0"}</strong> of {total.toLocaleString("en-US")} {total === 1 ? "product" : "products"}</p>
    <span className="ml-auto">{sortFilter ? <SortTo filter={sortFilter} /> : <SortSelect value={sort} />}</span></div>;
}
/** `base` ends with a slash. Search pages use ?page=, other lists use /page/2/. */
export function Pagination({ page, pages, base, query }: { page: number; pages: number; base: string; query?: string }) {
  if (pages < 2) return null;
  const to = (n: number) => { if (query === undefined) return n === 1 ? base : `${base}page/${n}/`; const q = new URLSearchParams(query); if (n > 1) q.set("page", String(n)); const s = q.toString(); return base + (s ? "?" + s : ""); };
  const cls = "press grid h-11.5 min-w-11.5 place-items-center rounded-full px-1 font-medium";
  return <nav aria-label="Pages" className="mt-5 flex flex-wrap justify-center gap-1.5">{page > 1 && <GoLink toGrid href={to(page - 1)} rel="prev" className={`${cls} bg-soft px-4.5 hover:bg-grey`}>Back</GoLink>}{pageList(page, pages).map((n, i) => n === null ? <span key={`g${i}`} className="grid h-11.5 w-5 place-items-center" aria-hidden>…</span> : <GoLink toGrid key={n} href={to(n)} aria-current={n === page ? "page" : undefined} aria-label={`Page ${n}`} className={`${cls} ${n === page ? "bg-red text-white hover:bg-deep" : "bg-soft hover:bg-grey"}`}>{n}</GoLink>)}{page < pages && <GoLink toGrid href={to(page + 1)} rel="next" className={`${cls} bg-soft px-4.5 hover:bg-grey`}>Next</GoLink>}</nav>;
}
/** Sorting on a category or brand page opens the same list in the shop, already sorted. */
export function SortTo({ filter }: { filter: string }) { const go = useGo(); return <SortPick value="popular" onChange={(v) => { if (v !== "popular") go(`/shop/?${filter}&sort=${v}`); }} />; }
export function SortSelect({ value }: { value: string }) {
  const go = useGo(), path = usePathname(), sp = useSearchParams();
  return <SortPick value={value} onChange={(v) => { const q = new URLSearchParams(sp); q.delete("page"); if (v === "popular") q.delete("sort"); else q.set("sort", v); go(`${path}?${q}`); }} />;
}
