"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
/** Reloads the data while the screen is visible, and not while someone is typing. One timer chain, reset after each refresh: returning to the tab refreshes once (not again a moment later when the old interval fires), a slow refresh cannot stack overlapping router.refresh() calls, and a half-typed reply/search is never re-rendered under the person's fingers — that tick is skipped and the next one tries again. */
export function Refresh({ every }: { every: number }) {
  const r = useRouter();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>, last = Date.now();
    const typing = () => { const a = document.activeElement as HTMLElement | null; return !!a && (a.isContentEditable || a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "file"].includes((a as HTMLInputElement).type))); };
    const tick = () => { if (document.visibilityState === "visible" && navigator.onLine && !typing()) { last = Date.now(); r.refresh(); } t = setTimeout(tick, every * 1000); };
    const back = () => { if (document.visibilityState !== "visible") return; clearTimeout(t); if (Date.now() - last >= every * 1000) tick(); else t = setTimeout(tick, every * 1000 - (Date.now() - last)); };
    t = setTimeout(tick, every * 1000);
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", back); };
  }, [r, every]);
  return null;
}
export function ToEnd({ n }: { n: number }) { const ref = useRef<HTMLDivElement>(null); useEffect(() => { const b = ref.current?.parentElement; if (b) b.scrollTop = b.scrollHeight; }, [n]); return <div ref={ref} />; }
export function MarkRead({ action }: { action: () => Promise<unknown> }) { useEffect(() => { const t = setTimeout(() => void action(), 1500); return () => clearTimeout(t); }, [action]); return null; }
