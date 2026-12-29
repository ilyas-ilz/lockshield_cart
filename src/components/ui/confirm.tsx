"use client";
import { useEffect, useId, useRef, useState } from "react";
export type Ask = { title: string; text?: string; yes: string; no?: string; danger?: boolean };
type Job = Ask & { done: (ok: boolean) => void };
const EV = "lsc-confirm";
/** Asks in our own window. The answer is true only when the person presses the action button. */
export const confirmBox = (a: Ask) => new Promise<boolean>((done) => { if (!dispatchEvent(new CustomEvent<Job>(EV, { cancelable: true, detail: { ...a, done } }))) return; done(false); });
/* Neutral backdrop for this dialog only. The shared .sheet backdrop is a warm
   rgb(40 8 10 / .45); over the mini-cart drawer (same tint) the two stack into
   a heavy red-brown wash. dialog.confirm-sheet outranks .sheet, so globals.css
   and the drawer stay untouched. showModal() puts this in the top layer, above
   any drawer opened before it. */
const CSS = `dialog.confirm-sheet::backdrop{background:rgb(0 0 0/.48);backdrop-filter:blur(2px);transition:background .16s ease}dialog.confirm-sheet.confirm-out{animation:confirm-out .16s ease-in forwards}dialog.confirm-sheet.confirm-out::backdrop{background:rgb(0 0 0/0)}@keyframes confirm-out{to{opacity:0;transform:translateY(6px) scale(.98)}}@media (prefers-reduced-motion:reduce){dialog.confirm-sheet.confirm-out{animation:none}dialog.confirm-sheet::backdrop{transition:none}}`;
export function Confirmer() {
  const [j, set] = useState<Job | null>(null), [out, setOut] = useState(false), ref = useRef<HTMLDialogElement>(null), no = useRef<HTMLButtonElement>(null), said = useRef(false), timer = useRef(0), id = useId();
  useEffect(() => { const f = (e: Event) => { e.preventDefault(); clearTimeout(timer.current); setOut(false); said.current = false; set((old) => { old?.done(false); return (e as CustomEvent<Job>).detail; }); }; addEventListener(EV, f); return () => removeEventListener(EV, f); }, []);
  useEffect(() => { if (j && !ref.current?.open) { ref.current?.showModal(); no.current?.focus(); } }, [j]);
  /* Esc, backdrop click and the safe button all answer "no". Closing animates
     briefly first, unless the person prefers reduced motion. */
  const closeWith = (ok: boolean) => { if (out) return; said.current = ok; if (!ref.current?.open || matchMedia("(prefers-reduced-motion: reduce)").matches) { ref.current?.close(); return; } setOut(true); timer.current = window.setTimeout(() => ref.current?.close(), 160); };
  const end = () => { clearTimeout(timer.current); setOut(false); j?.done(said.current); set(null); };
  return <><style>{CSS}</style><dialog ref={ref} aria-labelledby={id} aria-describedby={j?.text ? `${id}t` : undefined} onClose={end} onCancel={(e) => { e.preventDefault(); closeWith(false); }} onClick={(e) => { if (e.target === ref.current) closeWith(false); }} className={`sheet confirm-sheet ${out ? "confirm-out" : ""}`}>{j && <div className="p-6 sm:p-7"><h2 id={id} className="text-[1.4rem] leading-tight font-semibold tracking-tight">{j.title}</h2>{j.text && <p id={`${id}t`} className="mt-2.5 text-[#3b3e46]">{j.text}</p>}<div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end"><button ref={no} type="button" onClick={() => closeWith(false)} className={`btn min-h-12 ${j.danger ? "bg-ink text-white hover:bg-black" : "btn-soft"}`}>{j.no ?? "Keep it"}</button><button type="button" onClick={() => closeWith(true)} className={`btn min-h-12 ${j.danger ? "border-[1.5px] border-red bg-white text-deep hover:bg-red hover:text-white focus-visible:bg-red focus-visible:text-white" : "btn-red"}`}>{j.yes}</button></div></div>}</dialog></>;
}
const say = (e: HTMLInputElement) => { const v = e.validity; return v.valueMissing ? (e.dataset.kind === "choice" ? "Choose one first" : e.type === "checkbox" ? "Tick this box first" : "Fill this in first") : v.typeMismatch ? (e.type === "email" ? "Write a full email address, such as name@company.com" : "This does not look right") : v.tooShort ? `Use at least ${e.minLength} characters` : v.patternMismatch ? e.title || "This does not look right" : e.validationMessage; };
/** Shows our own hint beside the first field that needs attention, in place of the browser's bubble. */
export function Hints() {
  const [h, set] = useState<{ msg: string; x: number; y: number } | null>(null), box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let busy = false, t = 0; const off = () => { clearTimeout(t); set(null); };
    const bad = (e: Event) => { e.preventDefault(); if (busy) return; busy = true; setTimeout(() => (busy = false)); const el = e.target as HTMLInputElement; el.focus(); el.scrollIntoView({ block: "center" }); requestAnimationFrame(() => { const r = el.getBoundingClientRect(); set({ msg: say(el), x: Math.max(12, Math.min(r.left, innerWidth - 300)), y: r.bottom + 8 }); clearTimeout(t); t = window.setTimeout(off, 6000); }); };
    document.addEventListener("invalid", bad, true); document.addEventListener("input", off); document.addEventListener("pointerdown", off); addEventListener("wheel", off, { passive: true });
    return () => { clearTimeout(t); document.removeEventListener("invalid", bad, true); document.removeEventListener("input", off); document.removeEventListener("pointerdown", off); removeEventListener("wheel", off); };
  }, []);
  useEffect(() => { if (h) box.current?.showPopover?.(); }, [h]);
  return h && <p ref={box} popover="manual" role="alert" style={{ left: h.x, top: h.y }} className="pop fixed inset-auto m-0 max-w-72 rounded-2xl border-0 bg-deep px-4 py-2.5 text-[.9375rem] font-medium text-white shadow-[0_18px_40px_-14px_rgb(163_12_22/.7)]">{h.msg}</p>;
}
