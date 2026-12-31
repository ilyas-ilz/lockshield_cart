"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { Check, ImageOff, Scale, X } from "lucide-react";
import { useEffect, useState } from "react";
import { COMPARE_MAX, compareHref, type CompareItem } from "@/core/compare";
import { imageUrl } from "@/core/media-url";
import { COMPARE_FULL_EVENT, compare, useCompare } from "./compare-store";

/** Scale button on every product card. Selected = red with a tick; a fourth tap is refused with a message from the bar. */
export function CompareButton({ item, className = "" }: { item: CompareItem; className?: string }) {
  const on = useCompare().some((x) => x.id === item.id);
  return <button type="button" aria-pressed={on} onClick={() => compare.toggle(item)}
    aria-label={on ? `Remove from compare: ${item.name}` : `Add to compare: ${item.name}`}
    title={on ? "In compare — tap to remove" : "Compare"}
    className={`grid size-11 shrink-0 place-items-center rounded-full border shadow-[0_6px_16px_-8px_rgb(15_16_19/.45)] transition-[background-color,color,transform] duration-200 active:scale-90 ${on ? "border-red bg-red text-white" : "border-line bg-white/95 text-ink hover:border-red hover:text-red"} ${className}`}>
    <span className="relative grid size-5 place-items-center" aria-hidden>
      <Scale size={19} className={`morph-icon ${on ? "morph-out" : ""}`} />
      <Check size={20} className={`morph-icon ${on ? "" : "morph-out"}`} />
    </span></button>;
}

/** Bar thumbnail. Stored sizes are only 320/640/1200 (media-url.ts) — asking for 160
    404s and shows the broken-image icon, so always use 320. A stale snapshot whose
    photo is gone falls back to a placeholder icon, never a broken image. */
function Thumb({ item }: { item: CompareItem }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [item.imgKey]);
  if (!item.imgKey || bad) return <span className="grid size-full place-items-center text-mut" aria-hidden><ImageOff size={18} /></span>;
  /* eslint-disable-next-line @next/next/no-img-element */
  return <img src={imageUrl(item.imgKey, 320)} alt="" onError={() => setBad(true)} className="size-full object-contain mix-blend-multiply" />;
}

/** Bottom compare bar: thumbnails, remove, clear, View Compare. Sits above the phone dock;
    the cart toast and loading dots lift above it (globals.css :has rules) so nothing overlaps. */
export function CompareBar() {
  const items = useCompare(), pathname = usePathname();
  const [full, setFull] = useState(0);
  useEffect(() => {
    const onFull = () => setFull((x) => x + 1);
    addEventListener(COMPARE_FULL_EVENT, onFull);
    return () => removeEventListener(COMPARE_FULL_EVENT, onFull);
  }, []);
  useEffect(() => { if (!full) return; const t = setTimeout(() => setFull(0), 3200); return () => clearTimeout(t); }, [full]);
  if (!items.length || pathname.startsWith("/compare")) return null;
  const ready = items.length >= 2;
  return <div className="compare-bar" role="region" aria-label="Product compare">
    {full > 0 && <p role="status" className="compare-full">Compare holds {COMPARE_MAX} products — remove one first.</p>}
    <div className="flex items-center gap-2.5 sm:gap-3">
      <span className="flex items-center gap-1.5 font-semibold whitespace-nowrap"><Scale size={18} aria-hidden className="text-amber" />Compare ({items.length})</span>
      <ul className="flex items-center gap-1.5" aria-label="Products selected to compare">
        {items.map((x) => <li key={x.id} className="compare-thumb group relative">
          <Link href={`/product/${x.slug}/`} aria-label={x.name} title={x.name} className="block size-11 overflow-hidden rounded-lg bg-white p-1">
            <Thumb item={x} />
          </Link>
          <button type="button" onClick={() => compare.remove(x.id)} aria-label={`Remove from compare: ${x.name}`}
            className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-white text-ink shadow transition-transform active:scale-90"><X size={13} aria-hidden /></button>
        </li>)}
        {Array.from({ length: COMPARE_MAX - items.length }, (_, i) => <li key={i} aria-hidden className="hidden size-11 place-items-center rounded-lg border border-dashed border-white/35 text-white/50 sm:grid"><Scale size={16} /></li>)}
      </ul>
      <button type="button" onClick={() => compare.clear()} className="min-h-11 px-1 text-sm text-white/75 underline-offset-2 hover:text-white hover:underline">Clear</button>
      {ready
        ? <Link href={compareHref(items.map((x) => x.id))} className="btn btn-red !min-h-11 shrink-0 !px-4">View Compare</Link>
        : <span className="shrink-0 text-sm whitespace-nowrap text-white/75" aria-live="polite">Add 1 more</span>}
    </div>
  </div>;
}

/** On /compare/, adopt the URL's products into the bar selection (shared links included). */
export function CompareAdopt({ items }: { items: CompareItem[] }) {
  const key = items.map((x) => x.id).join(",");
  useEffect(() => { if (items.length) compare.adopt(items); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [key]);
  return null;
}
