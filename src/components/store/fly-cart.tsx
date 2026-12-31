"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { Check, ShoppingCart, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { aed } from "@/core/money";
import { pct, vatNote } from "@/core/pricing";
import { priceCart, type Priced } from "@/server/actions/checkout";
import { Pic } from "../ui/pic";
import { confirmBox } from "../ui/confirm";
import { Qty } from "./cart-bits";
import { cart, useCart } from "./cart-store";
import { ADDED_EVENT, OPEN_CART_EVENT, cloneBox, coalesceToast, flightDuration, flightFrames, pickTarget, rectOf, type AddedDetail, type RectLike } from "./cart-motion";

type Clone = { id: number; src: string; from: RectLike; toX: number; toY: number };
const centre = (r: RectLike) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Landing feedback, timed to the thumbnail arriving: badge squash-pop and a small cart-icon nudge. */
function pulseCart() {
  if (reducedMotion()) return;
  document.querySelectorAll("[data-cart-badge]").forEach((b) => b.animate(
    [{ transform: "scale(1)" }, { transform: "scale(1.35)", offset: 0.35 }, { transform: "scale(.92)", offset: 0.65 }, { transform: "scale(1)" }],
    { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" }));
  document.querySelectorAll("[data-cart-icon]").forEach((i) => i.animate(
    [{ transform: "translateY(0) rotate(0deg)" }, { transform: "translateY(1.5px) rotate(-7deg) scale(1.08)", offset: 0.35 }, { transform: "translateY(0) rotate(5deg)", offset: 0.65 }, { transform: "translateY(0) rotate(0deg)" }],
    { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" }));
}
/** One flying thumbnail on a sampled arc. Transform and opacity only, so it stays smooth on a cheap phone. */
function FlyClone({ c, done }: { c: Clone; done: (id: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const box = cloneBox(c.from), f = centre(c.from);
  useEffect(() => {
    const el = ref.current; if (!el) { done(c.id); return; }
    const frames = flightFrames(c.toX - f.x, c.toY - f.y, box.startScale, box.endScale, c.id);
    const duration = flightDuration(innerWidth);
    el.classList.add("flying"); // will-change only while it is actually moving
    const a = el.animate(frames.map((k) => ({
      offset: k.offset,
      transform: `translate(calc(-50% + ${k.x}px), calc(-50% + ${k.y}px)) scale(${k.scale}) rotate(${k.rotate}deg)`,
      borderRadius: `${k.radius}px`,
      opacity: k.opacity,
    })), { duration, easing: "linear", fill: "forwards" });
    // The soft shadow fades on its own layer instead of animating box-shadow on the clone.
    const shadow = el.firstElementChild?.animate([{ opacity: 0.5 }, { opacity: 0.12 }], { duration, easing: "linear", fill: "forwards" });
    let live = true;
    const finish = () => { if (live) { live = false; done(c.id); } };
    a.onfinish = finish; a.oncancel = finish;
    return () => { live = false; a.cancel(); shadow?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);
  /* First frame already sits exactly over the source image at its on-screen
     size, so there is no pop before the animation takes over. */
  return <div ref={ref} aria-hidden className="fly-clone" style={{ left: f.x, top: f.y, width: box.width, height: box.height, transform: `translate(-50%,-50%) scale(${box.startScale})` }}>
    <span aria-hidden className="fly-shadow" />
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={c.src} alt="" draggable={false} className="relative size-full object-contain mix-blend-multiply" />
  </div>;
}
const Row = ({ a, b }: { a: string; b: string }) => <div className="flex justify-between gap-4"><dt>{a}</dt><dd className="text-right">{b}</dd></div>;
/** Total tweens to its new value; screen readers hear only the final figure, once. */
function AnimatedTotal({ fils }: { fils: number }) {
  const [shown, setShown] = useState(fils), from = useRef(fils);
  useEffect(() => {
    const start = from.current; from.current = fils;
    if (start === fils || reducedMotion()) { setShown(fils); return; }
    let raf = 0; const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(start + (fils - start) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fils]);
  return <><strong aria-hidden className="text-[1.6rem] leading-none font-semibold tracking-[-.03em]">{aed(shown)}</strong><span aria-live="polite" className="sr-only">{aed(fils)}</span></>;
}

/** Fly-to-cart, added toast, floating cart chip and the mini-cart drawer. Mounted once in the store layout. */
export function FlyCart() {
  const items = useCart(), count = items.reduce((s, x) => s + x.qty, 0), pathname = usePathname();
  const [clones, setClones] = useState<Clone[]>([]), [toast, setToast] = useState<{ count: number; at: number } | null>(null), [leaving, setLeaving] = useState(false), [chip, setChip] = useState(false), [open, setOpen] = useState(false), [closing, setClosing] = useState(false), [flash, setFlash] = useState<number | null>(null);
  const [priced, setPriced] = useState<Priced | null>(null), [loading, setLoading] = useState(false), [failed, setFailed] = useState(false);
  const seq = useRef(0), flying = useRef(0), toastTimer = useRef(0), leaveTimer = useRef(0), closeTimer = useRef(0), flashTimer = useRef(0), prevQty = useRef(new Map<number, number>()), opener = useRef<HTMLElement | null>(null), dialog = useRef<HTMLDialogElement>(null), closeBtn = useRef<HTMLButtonElement>(null);

  const clearToast = useCallback(() => { clearTimeout(toastTimer.current); clearTimeout(leaveTimer.current); setToast(null); setChip(false); setLeaving(false); }, []);
  useEffect(() => {
    const onAdded = (e: Event) => {
      const d = (e as CustomEvent<AddedDetail>).detail; if (!d) return;
      try { navigator.vibrate?.(10); } catch { /* no haptics on this phone */ }
      setToast((t) => coalesceToast(t, d.qty, Date.now())); setLeaving(false);
      clearTimeout(toastTimer.current); clearTimeout(leaveTimer.current);
      toastTimer.current = window.setTimeout(() => {
        setLeaving(true); // slide/fade out first, then unmount
        leaveTimer.current = window.setTimeout(() => { setToast(null); setChip(false); setLeaving(false); }, reducedMotion() ? 0 : 240);
      }, 2600);
      const targets = [...document.querySelectorAll("[data-cart-target]")], rects = targets.map(rectOf), at = pickTarget(rects, innerWidth, innerHeight);
      setChip(at < 0);
      if (reducedMotion() || !d.imgSrc || flying.current >= 3) { pulseCart(); return; }
      const to = at >= 0 ? centre(rects[at]) : { x: innerWidth - 44, y: innerHeight - 152 };
      flying.current += 1; setClones((l) => [...l, { id: ++seq.current, src: d.imgSrc!, from: d.fromRect, toX: to.x, toY: to.y }]);
    };
    const onOpen = (e: Event) => { opener.current = (e as CustomEvent<{ opener?: HTMLElement | null }>).detail?.opener ?? (document.activeElement as HTMLElement | null); clearToast(); setOpen(true); };
    addEventListener(ADDED_EVENT, onAdded); addEventListener(OPEN_CART_EVENT, onOpen);
    return () => { removeEventListener(ADDED_EVENT, onAdded); removeEventListener(OPEN_CART_EVENT, onOpen); clearTimeout(toastTimer.current); clearTimeout(leaveTimer.current); };
  }, [clearToast]);
  const landed = useCallback((id: number) => { flying.current = Math.max(0, flying.current - 1); setClones((l) => l.filter((c) => c.id !== id)); pulseCart(); }, []);
  /* Nothing flies or lingers across a page change. */
  const firstPath = useRef(true);
  useEffect(() => {
    if (firstPath.current) { firstPath.current = false; return; }
    flying.current = 0; setClones([]); clearToast(); clearTimeout(closeTimer.current); setClosing(false);
    if (dialog.current?.open) dialog.current.close();
  }, [pathname, clearToast]);

  useEffect(() => {
    const dlg = dialog.current; if (!open || !dlg) return;
    if (!dlg.open) dlg.showModal();
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden"; closeBtn.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  const sig = JSON.stringify(items);
  useEffect(() => {
    if (!open) return; if (!items.length) { setPriced(null); setLoading(false); setFailed(false); return; }
    let live = true; setLoading(true);
    const t = setTimeout(() => priceCart(items).then((r) => { if (!live) return; setLoading(false); if (!r) { setFailed(true); return; } setFailed(false); setPriced(r); items.filter((i) => !r.lines.some((l) => l.id === i.id)).forEach((i) => cart.set(i.id, 0)); }).catch(() => { if (live) { setLoading(false); setFailed(true); } }), priced ? 200 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [open, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  /* Brief highlight on the drawer row whose quantity just changed. */
  useEffect(() => {
    const prev = prevQty.current;
    if (open) {
      const changed = items.find((i) => prev.has(i.id) && prev.get(i.id) !== i.qty);
      if (changed) { setFlash(changed.id); clearTimeout(flashTimer.current); flashTimer.current = window.setTimeout(() => setFlash(null), 650); }
    }
    prevQty.current = new Map(items.map((i) => [i.id, i.qty]));
  }, [items, open]);
  useEffect(() => () => { clearTimeout(closeTimer.current); clearTimeout(flashTimer.current); }, []);
  /* Animated close for X / backdrop / Esc / Continue; instant when a link is taking the shopper somewhere. */
  const close = (animated = true) => {
    const dlg = dialog.current; if (!dlg?.open || closing) return;
    if (!animated || reducedMotion()) { dlg.close(); return; }
    setClosing(true);
    closeTimer.current = window.setTimeout(() => dlg.close(), 270);
  };
  const onClose = () => { setOpen(false); setClosing(false); opener.current?.focus?.(); };
  const t = priced?.totals, left = priced && t ? priced.freeFromFils - t.goodsFils : 0;
  /* Same VAT wording as the cart page: one rate named, mixed rates said plainly. */
  const rates = priced ? [...new Set(priced.lines.map((l) => `${l.vatBps}/${l.vatIn}`))] : [], vatLabel = !priced?.lines.length ? "VAT" : rates.length === 1 ? (priced.lines[0]!.vatIn ? `Includes VAT ${pct(priced.lines[0]!.vatBps)}%` : `VAT ${pct(priced.lines[0]!.vatBps)}%`) : "VAT (mixed rates)";

  return <>
    <div aria-hidden className="pointer-events-none fixed inset-0 z-40">{clones.map((c) => <FlyClone key={c.id} c={c} done={landed} />)}</div>
    {toast && !open && <div className={`cart-toast ${leaving ? "cart-toast-out" : ""}`} role="status"><span className="flex items-center gap-1.5 font-medium"><Check size={17} aria-hidden className="text-green" /><span key={toast.count} className="num-pop inline-block">{toast.count === 1 ? "Added to cart" : `${toast.count} items added`}</span></span><button type="button" className="inline-flex min-h-11 items-center px-2 font-semibold text-red underline underline-offset-3" onClick={(e) => { opener.current = e.currentTarget; clearToast(); setOpen(true); }}>View cart</button><span key={toast.at} aria-hidden className="cart-toast-bar" /></div>}
    {chip && toast && !open && <button type="button" aria-label={`Cart, ${count} ${count === 1 ? "item" : "items"}`} onClick={(e) => { opener.current = e.currentTarget; clearToast(); setOpen(true); }} className={`cart-chip fixed right-4 bottom-36 z-40 grid size-14 place-items-center rounded-full bg-red text-white shadow-[0_14px_38px_-10px_rgb(15_16_19/.45)] active:scale-90 lg:bottom-6 ${leaving ? "cart-chip-out" : ""}`}><span data-cart-icon className="inline-flex"><ShoppingCart size={23} aria-hidden /></span>{count > 0 && <span data-cart-badge className="absolute -top-1 -right-1 min-w-5 rounded-full bg-white px-1 text-center text-xs leading-5 font-semibold text-deep ring-2 ring-red">{count > 99 ? "99+" : count}</span>}</button>}
    <dialog ref={dialog} aria-label="Your cart" onClose={onClose} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === dialog.current) close(); }} className={`cart-drawer ${closing ? "cart-drawer-out" : ""}`}>
      {open && <div className="flex max-h-[inherit] min-h-0 flex-col lg:h-full">
        <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3"><h2 className="h-title">Your cart{count > 0 && <span className="text-mut"> · {count} {count === 1 ? "item" : "items"}</span>}</h2><button ref={closeBtn} type="button" aria-label="Close cart" onClick={() => close()} className="grid size-11 shrink-0 place-items-center rounded-full bg-soft transition-transform active:scale-90"><X size={20} aria-hidden /></button></div>
        {!items.length ? <div className="px-5 pb-6"><p className="font-medium">Your cart is empty.</p><p className="mt-1 text-mut">Add products, or send us your list and we price it for you.</p><div className="mt-4 flex flex-wrap gap-2.5"><Link href="/shop/" onClick={() => close(false)} className="btn btn-red">Shop products</Link><Link href="/request-a-quote/" onClick={() => close(false)} className="btn btn-soft">Send a list</Link></div></div>
        : <>
          <ul className="min-h-0 flex-1 overflow-y-auto px-5" aria-busy={loading}>{items.map((i, n) => { const l = priced?.lines.find((x) => x.id === i.id); if (!l) return <li key={i.id} className="sk my-2 h-20 rounded-card" aria-hidden />; return <li key={i.id} style={{ animationDelay: `${Math.min(n, 6) * 45}ms` }} className={`cart-row grid grid-cols-[4rem_1fr] items-center gap-x-3 gap-y-2 border-t border-line py-3 first:border-t-0 ${flash === i.id ? "cart-row-flash" : ""}`}>
            <span className="block aspect-square overflow-hidden rounded-xl bg-soft p-2">{l.imageKey && <Pic k={l.imageKey} alt="" sizes="64px" className="size-full object-contain mix-blend-multiply" />}</span>
            <div className="min-w-0"><Link href={`/product/${l.slug}/`} onClick={() => close(false)} className="leading-snug font-medium hover:underline">{l.name}</Link><p className="text-[.9375rem] text-mut">{l.unitFils === null ? "Price on request" : `${aed(l.unitFils)} each ${vatNote({ vatBps: l.vatBps, pricesIncludeVat: l.vatIn })}${l.unitGrossFils !== null ? ` (${aed(l.unitGrossFils)} with VAT)` : ""}`}{!l.inStock ? <span className="text-bad">, out of stock</span> : l.stockLabel !== "In Stock" ? <span className="text-warn">, {l.stockLabel}</span> : null}</p></div>
            <div className="col-span-2 flex items-center justify-between gap-2"><span className="rounded-full bg-soft"><Qty value={i.qty} set={(q) => cart.set(i.id, q)} name={l.name} max={l.maxQty} /></span><strong className="ml-auto font-semibold whitespace-nowrap">{l.unitFils === null ? "Ask" : aed(l.unitFils * i.qty)}</strong><button type="button" aria-label={`Remove ${l.name}`} onClick={async () => { if (await confirmBox({ title: "Remove this from your cart?", text: l.name, yes: "Remove", danger: true })) cart.set(i.id, 0); }} className="grid size-11 place-items-center rounded-full text-mut transition-transform hover:bg-redt hover:text-deep active:scale-90"><Trash2 size={18} aria-hidden /></button></div>
          </li>; })}</ul>
          <div className="border-t border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {failed && !priced ? <div role="alert" className="rounded-2xl bg-redt px-4 py-3"><p className="font-medium text-deep">Prices could not load. Check your connection.</p><button type="button" className="mt-2 font-semibold text-red underline underline-offset-3" onClick={() => { setFailed(false); setPriced(null); setLoading(true); priceCart(items).then((r) => { setLoading(false); if (r) setPriced(r); else setFailed(true); }).catch(() => { setLoading(false); setFailed(true); }); }}>Try again</button></div>
            : priced && t ? <><dl className="flex flex-col gap-1.5"><Row a={`${count} ${count === 1 ? "item" : "items"}`} b={aed(t.goodsFils)} /><Row a="Delivery" b={t.deliveryFils === null ? "Confirmed with your order" : t.deliveryFils ? aed(t.deliveryFils) : "Free"} />{t.netFils !== undefined && <Row a="Before VAT" b={aed(t.netFils)} />}<Row a={vatLabel} b={aed(t.vatFils)} /></dl>
              {!t.needsQuote && left > 0 && <p className="mt-2.5 rounded-xl bg-soft px-3.5 py-2.5 text-[.9375rem]">Add {aed(left)} more for free delivery.</p>}
              <p className="mt-2.5 flex items-baseline justify-between"><span>Total</span>{t.needsQuote ? <strong className="text-[1.6rem] leading-none font-semibold tracking-[-.03em]">We send the price</strong> : <AnimatedTotal fils={t.totalFils} />}</p>
              <p className="mt-1.5 text-[.9375rem] text-mut">No payment now. We save your order first, then WhatsApp opens so we can confirm stock and delivery.</p></>
            : <div className="sk h-24 rounded-card" role="status" aria-label="Loading prices" />}
            <div className="mt-4 flex flex-col gap-2.5"><Link href="/cart/" onClick={() => close(false)} className="btn btn-red min-h-13 text-base">Checkout</Link><div className="flex gap-2.5"><Link href="/cart/" onClick={() => close(false)} className="btn btn-soft min-h-12 flex-1">View cart</Link><button type="button" onClick={() => close()} className="btn btn-soft min-h-12 flex-1">Continue shopping</button></div></div>
          </div></>}
      </div>}
    </dialog>
  </>;
}
