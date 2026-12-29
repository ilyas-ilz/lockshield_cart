"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
const phone = () => innerWidth < 640;
/** A box that opens under its button on a computer and slides up from the bottom on a phone. It sits above everything, also inside dialogs. */
export function usePop(minWidth = 0) {
  const btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false);
  const close = useCallback((back = true) => { setOpen(false); if (back) btn.current?.focus({ preventScroll: true }); }, []);
  useLayoutEffect(() => {
    const p = box.current, b = btn.current; if (!open || !p || !b) return;
    const place = () => {
      p.style.cssText = ""; if (phone()) return;
      const r = b.getBoundingClientRect(), w = Math.min(Math.max(r.width, minWidth), innerWidth - 24), below = innerHeight - r.bottom - 18, above = r.top - 18, up = below < Math.min(p.scrollHeight, 340) && above > below;
      p.style.width = `${w}px`; p.style.left = `${Math.max(12, Math.min(r.left, innerWidth - w - 12))}px`; p.style.maxHeight = `${Math.max(180, Math.min(420, up ? above : below))}px`;
      /* A calendar is always shown whole: it moves up as far as it needs to. */
      if (p.getAttribute("role") === "dialog") { p.style.maxHeight = `${innerHeight - 24}px`; p.style.top = `${Math.max(12, Math.min(r.bottom + 6, innerHeight - p.offsetHeight - 12))}px`; return; }
      if (up) p.style.bottom = `${innerHeight - r.top + 6}px`; else p.style.top = `${r.bottom + 6}px`;
    };
    p.showPopover?.(); place();
    const scroll = (e: Event) => { if (!p.contains(e.target as Node)) place(); };
    const out = (e: PointerEvent) => {
      const t = e.target as Node; if (p.contains(t) || b.contains(t)) return; setOpen(false);
      /* On a phone the tap that closes the sheet must not also press what is behind it. */
      if (phone()) { const stop = (c: Event) => { c.preventDefault(); c.stopPropagation(); }; document.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => document.removeEventListener("click", stop, true), 400); }
    };
    addEventListener("resize", place); addEventListener("scroll", scroll, true); document.addEventListener("pointerdown", out);
    return () => { removeEventListener("resize", place); removeEventListener("scroll", scroll, true); document.removeEventListener("pointerdown", out); if (p.matches(":popover-open")) p.hidePopover(); };
  }, [open, minWidth]);
  return { btn, box, open, setOpen, close };
}
/** Puts the first value back when the form around the field is cleared. */
export function useReset(ref: React.RefObject<HTMLElement | null>, back: () => void) {
  const f = useRef(back); f.current = back;
  useEffect(() => { const form = ref.current?.closest("form"), on = () => f.current(); form?.addEventListener("reset", on); return () => form?.removeEventListener("reset", on); }, [ref]);
}
