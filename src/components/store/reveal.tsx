"use client";
import { useEffect, useRef } from "react";
/** Fades a below-the-fold homepage section in once, as it scrolls into view.
    Content is plain visible HTML by default: this only arms sections that are
    already off screen after hydration, so no-JS, search engines and anyone
    asking for less motion simply see the section. */
export function Reveal({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < innerHeight * 0.92) return;
    el.classList.add("reveal-armed");
    const io = new IntersectionObserver((hits) => {
      if (hits.some((h) => h.isIntersecting)) { el.classList.add("reveal-in"); io.disconnect(); }
    }, { rootMargin: "0px 0px -8% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={box}>{children}</div>;
}
