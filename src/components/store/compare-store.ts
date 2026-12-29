"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { COMPARE_MAX, toggleCompare, type CompareItem } from "@/core/compare";
/* Compare selection, kept on this device like the cart. Snapshots (name/photo) ride along
   so the bottom bar can draw thumbnails on any page without a fetch. */
const KEY = "lsc-compare", EMPTY: CompareItem[] = []; let mem: CompareItem[] | null = null; const subs = new Set<() => void>();
/** Snapshots store the raw media key ("public/..."); imageUrl adds "-320.webp" etc.
    Older/stale snapshots may hold a full path or a sized filename — strip those back
    to the key so the bar thumbnail resolves instead of 404ing. Ids are preserved. */
export function cleanImgKey(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let k = v.trim();
  if (!k) return null;
  k = k.replace(/^https?:\/\/[^/]+/, "").replace(/^\/?media\//, "").replace(/^\//, "");
  k = k.replace(/-(?:160|320|640|1200)\.webp$/i, "").replace(/\.webp$/i, "");
  return k || null;
}
const cleanItem = (x: CompareItem): CompareItem => ({ id: x.id, slug: x.slug, name: x.name, imgKey: cleanImgKey(x.imgKey) });
function read(): CompareItem[] {
  if (mem) return mem;
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    mem = Array.isArray(j) ? j.filter((x): x is CompareItem => Number.isInteger(x?.id) && x.id > 0 && typeof x?.slug === "string" && typeof x?.name === "string")
      .filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i).slice(0, COMPARE_MAX)
      .map(cleanItem) : [];
  } catch { mem = []; }
  return mem!;
}
function write(nextIn: CompareItem[]) { const next = nextIn.map(cleanItem); mem = next; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: selection lasts for this visit */ } subs.forEach((f) => f()); }
const subscribe = (f: () => void) => { const s = (e: StorageEvent) => { if (e.key === KEY) { mem = null; f(); } }; subs.add(f); window.addEventListener("storage", s); return () => { subs.delete(f); window.removeEventListener("storage", s); }; };
/* Same mount gate as the cart: server and first client render both show no
   selection; the saved picks appear after mount (no hydration mismatch). */
export function useCompare() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? items : EMPTY;
}
export const COMPARE_FULL_EVENT = "lsc-compare-full";
export const compare = {
  /** Returns what happened so the button can announce "compare is full" instead of silently doing nothing. */
  toggle(item: CompareItem): "added" | "removed" | "full" {
    const r = toggleCompare(read().map((x) => x.id), item.id);
    if (r.state === "full") { dispatchEvent(new CustomEvent(COMPARE_FULL_EVENT)); return "full"; }
    write(r.state === "removed" ? read().filter((x) => x.id !== item.id) : [...read(), item]);
    return r.state;
  },
  remove(id: number) { write(read().filter((x) => x.id !== id)); },
  clear() { write([]); },
  /** The /compare/ page adopts the ids in its URL, so a shared link and the bar agree. */
  adopt(items: CompareItem[]) { write(items.slice(0, COMPARE_MAX)); },
};
