"use client";
import { useEffect } from "react";
/** Links such as /admin/settings/#money open that part of the page. */
export function OpenHash() {
  useEffect(() => { const go = () => { const e = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (e instanceof HTMLDetailsElement) { e.open = true; e.scrollIntoView({ block: "start" }); } }; go(); addEventListener("hashchange", go); return () => removeEventListener("hashchange", go); }, []);
  return null;
}
