"use client";
import Link from "@/components/link";
import { Check, MessageCircle, Minus, Plus, ShoppingCart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { aed } from "@/core/money";
import { cart, useCart } from "./cart-store";
import { announceAdded, openMiniCart, rectOf } from "./cart-motion";
export function CartLink() {
  const n = useCart().reduce((s, x) => s + x.qty, 0);
  /* Plain click opens the mini-cart; the /cart/ href stays for cmd/middle-click and no-JS.
     The count updates at once; the badge pop is timed to the thumbnail landing (fly-cart), not to the click. */
  return <Link href="/cart/" data-cart-target="header" onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); openMiniCart(e.currentTarget); } }} className="btn btn-red max-sm:!px-3.5" aria-label={`Cart, ${n} ${n === 1 ? "item" : "items"}`}><span data-cart-icon className="inline-flex"><ShoppingCart size={18} aria-hidden /></span><span className="max-sm:hidden">Cart</span>{n > 0 && <span data-cart-badge className="inline-block min-w-5 rounded-full bg-white px-1.5 text-center text-xs leading-5 font-semibold text-deep">{n}</span>}</Link>;
}
function useAdded() { const [on, set] = useState(0); useEffect(() => { if (!on) return; const t = setTimeout(() => set(0), 1600); return () => clearTimeout(t); }, [on]); return [on, () => set((x) => x + 1)] as const; }
/** The image already on screen: its currentSrc is decoded and cached, so the flying clone never starts blank. */
const shownImg = (img: HTMLImageElement | null | undefined, fallback?: string | null) => img?.currentSrc || img?.src || fallback || null;
export function AddRound({ id, name, imgSrc }: { id: number; name: string; imgSrc?: string | null }) {
  const [on, mark] = useAdded();
  return <button type="button" onClick={(e) => { cart.add(id); mark(); const img = e.currentTarget.closest("article")?.querySelector("img"); announceAdded({ imgSrc: shownImg(img, imgSrc), name, qty: 1, fromRect: rectOf(img ?? e.currentTarget) }); }} aria-label={`Add to cart: ${name}`} title="Add to cart" className={`grid size-11 shrink-0 place-items-center rounded-full text-white transition-[background-color,transform] duration-200 active:scale-90 ${on ? "bg-wa" : "bg-red hover:bg-deep"}`}>
    <span className="relative grid size-5 place-items-center" aria-hidden>
      <Plus size={20} className={`morph-icon ${on ? "morph-out" : ""}`} />
      <Check size={20} className={`morph-icon ${on ? "" : "morph-out"}`} />
    </span>
    <span role="status" className="sr-only">{on ? "Added" : ""}</span></button>;
}
/** Full-width card button: same fly-to-cart, toast and drawer as the round button. */
export function AddButton({ id, name, imgSrc, maxQty }: { id: number; name: string; imgSrc?: string | null; maxQty?: number | null }) {
  const [on, mark] = useAdded(), inCart = useCart().find((x) => x.id === id)?.qty ?? 0, full = maxQty !== null && maxQty !== undefined && inCart >= maxQty;
  return <button type="button" disabled={full} onClick={(e) => { if (full) return; cart.add(id); mark(); const img = e.currentTarget.closest("article")?.querySelector("img"); announceAdded({ imgSrc: shownImg(img, imgSrc), name, qty: 1, fromRect: rectOf(img ?? e.currentTarget) }); }} aria-label={full ? `All available ${name} are in your cart` : `Add to cart: ${name}`} className={`btn w-full !min-h-11 !rounded-xl !px-3 text-[.9375rem] transition-colors duration-200 ${full ? "btn-soft" : on ? "btn-wa" : "btn-red"}`}>
    <MorphLabel on={on} add={full ? <><Check size={17} aria-hidden />Max in cart</> : <><ShoppingCart size={17} aria-hidden />Add to Cart</>} added={<><Check size={18} aria-hidden />Added</>} />
    <span role="status" className="sr-only">{on ? "Added" : ""}</span></button>;
}
export function Qty({ value, set, name, max }: { value: number; set: (n: number) => void; name: string; max?: number | null }) {
  const cap = (n: number) => max !== null && max !== undefined ? Math.min(max, n) : n;
  const input = useRef<HTMLInputElement>(null), first = useRef(true);
  /* A small pop on the number when it changes. The input itself is never remounted, so typing keeps focus. */
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const el = input.current; if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ transform: "scale(1.22)" }, { transform: "scale(1)" }], { duration: 240, easing: "cubic-bezier(.22,1,.36,1)" });
  }, [value]);
  return <div className="flex h-12 shrink-0 items-center rounded-full bg-white"><button type="button" aria-label={`One fewer ${name}`} onClick={() => set(Math.max(1, value - 1))} className="grid h-12 w-11 place-items-center rounded-full transition-transform active:scale-85"><Minus size={17} aria-hidden /></button><input ref={input} aria-label={`Quantity of ${name}`} inputMode="numeric" value={value} onChange={(e) => set(cap(Math.min(9999, Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1))))} className="h-11 w-10 bg-transparent text-center font-semibold" /><button type="button" aria-label={`One more ${name}`} onClick={() => set(cap(value + 1))} disabled={max !== null && max !== undefined && value >= max} className="grid h-12 w-11 place-items-center rounded-full transition-transform active:scale-85"><Plus size={17} aria-hidden /></button></div>;
}
/** Add / Added labels share one grid cell and crossfade, so the button never changes width mid-tap. */
const MorphLabel = ({ on, add, added }: { on: number; add: React.ReactNode; added: React.ReactNode }) => <span className="grid place-items-center">
  <span aria-hidden={!!on} className={`morph-label ${on ? "morph-out" : ""}`}>{add}</span>
  <span aria-hidden={!on} className={`morph-label ${on ? "" : "morph-out"}`}>{added}</span>
</span>;
export function BuyBox({ id, name, wa, priceFils, vatBps, pricesIncludeVat, imgSrc, maxQty, children }: { id: number; name: string; wa: string; priceFils: number; vatBps: number; pricesIncludeVat: boolean; imgSrc?: string | null; maxQty?: number | null; children?: React.ReactNode }) {
  const vatShort = vatBps <= 0 ? "No VAT" : pricesIncludeVat ? "incl. VAT" : "+ VAT";
  const [q, setQ] = useState(1), [on, mark] = useAdded();
  const inCart = useCart().find((x) => x.id === id)?.qty ?? 0, room = maxQty === null || maxQty === undefined ? null : Math.max(0, maxQty - inCart);
  const add = (e: React.MouseEvent<HTMLButtonElement>) => { const n = room === null ? q : Math.min(q, room); if (n <= 0) return; cart.add(id, n); mark(); const img = document.querySelector<HTMLImageElement>("[data-gallery] img"); announceAdded({ imgSrc: shownImg(img, imgSrc), name, qty: n, fromRect: rectOf(img ?? e.currentTarget) }); };
  return <><div className="flex flex-col gap-2"><span className="text-sm font-medium" aria-hidden>Quantity</span><div className="flex flex-nowrap items-stretch gap-2"><Qty value={q} set={setQ} name={name} max={room === null ? null : Math.max(1, room)} /><button type="button" className={`btn min-h-12 min-w-0 flex-1 !px-3 text-[.95rem] whitespace-nowrap transition-colors duration-200 max-lg:hidden ${on ? "btn-wa" : "btn-red"}`} onClick={add}><MorphLabel on={on} add="Add to cart" added={<><Check size={19} aria-hidden />Added</>} /></button></div>{children && <div className="flex gap-2">{children}</div>}</div>
    <div className="bar-float gap-2 lg:hidden"><a href={wa} data-wa="product" target="_blank" rel="noopener" aria-label="Ask on WhatsApp" className="btn btn-wa min-h-13 !px-4"><MessageCircle size={21} aria-hidden /></a><button type="button" className={`btn min-h-13 flex-1 transition-colors duration-200 ${on ? "btn-deep" : "btn-red"}`} onClick={add}><MorphLabel on={on} add={<><ShoppingCart size={18} aria-hidden />Add to cart<span className="font-normal">{aed(priceFils * q)} {vatShort}{q > 1 ? ` (${q} × ${aed(priceFils)})` : ""}</span></>} added={<><Check size={19} aria-hidden />Added</>} /></button></div><span role="status" className="sr-only">{on ? "Added to cart" : ""}</span></>;
}
