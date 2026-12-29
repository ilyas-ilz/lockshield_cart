"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Lets the page editor and its preview talk to each other. Links do nothing inside the preview. */
export function PreviewBridge() {
  const router = useRouter();
  useEffect(() => { if (parent === window) return;
    const get = (e: MessageEvent) => { if (e.origin !== location.origin || !e.data?.lsc) return; if (e.data.t === "refresh") router.refresh(); if (e.data.t === "show") { const el = document.querySelector<HTMLElement>(`[data-section="${CSS.escape(String(e.data.id))}"]`); el?.scrollIntoView({ block: "start", behavior: "smooth" }); el?.animate([{ outline: "3px solid #d3131f", outlineOffset: "-3px" }, { outline: "3px solid transparent", outlineOffset: "-3px" }], 1400); } };
    const click = (e: MouseEvent) => { const t = e.target as HTMLElement; if (t.closest("a[href],form button,button[type=submit]")) { e.preventDefault(); e.stopPropagation(); } const s = t.closest<HTMLElement>("[data-section]"); if (s) parent.postMessage({ lsc: true, t: "pick", id: s.dataset.section }, location.origin); };
    addEventListener("message", get); document.addEventListener("click", click, true); return () => { removeEventListener("message", get); document.removeEventListener("click", click, true); }; }, [router]);
  return null;
}
