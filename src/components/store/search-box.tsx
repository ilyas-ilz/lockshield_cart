"use client";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
type Hit = { slug: string; name: string; price: string };
/** Works as a plain form without JavaScript; suggestions are extra. */
export function SearchBox() {
  const [q, setQ] = useState(""), [hits, setHits] = useState<Hit[]>([]), [at, setAt] = useState(-1), [open, setOpen] = useState(false), id = useId(), router = useRouter(), box = useRef<HTMLFormElement>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.current?.focus(); input.current?.select(); } }; document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key); }, []);
  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const c = new AbortController(), t = setTimeout(() => fetch(`/api/suggest/?q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then((j) => { setHits(j); setAt(-1); }).catch(() => {}), 160);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  useEffect(() => { const off = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("pointerdown", off); return () => document.removeEventListener("pointerdown", off); }, []);
  const show = open && hits.length > 0;
  return <form ref={box} action="/shop/" role="search" className="search-shell relative order-last flex min-w-0 flex-[1_1_100%] items-center gap-2.5 rounded-full bg-soft px-4 lg:order-none lg:flex-1" onSubmit={(e) => { const h = hits[at]; if (show && h) { e.preventDefault(); setOpen(false); router.push(`/product/${h.slug}/`); } else setOpen(false); }}>
    <Search size={19} className="shrink-0 text-mut" aria-hidden />
    <input ref={input} name="q" type="search" value={q} autoComplete="off" maxLength={80} placeholder="Search by product name, brand, model or part number…" aria-label="Search products" role="combobox" aria-expanded={show} aria-controls={id} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} className="h-11.5 min-w-0 flex-1 bg-transparent text-base outline-none lg:text-[.9375rem]"
      onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (!show) return; if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => (a + 1) % hits.length); } if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => (a <= 0 ? hits.length - 1 : a - 1)); } }} />
    <kbd aria-hidden className="hidden shrink-0 rounded-md border border-line bg-white px-1.5 py-0.5 text-[11px] font-medium text-mut lg:block">Ctrl + K</kbd>{show && <ul id={id} role="listbox" aria-label="Matching products" className="pop absolute inset-x-0 top-[calc(100%+.4rem)] z-40 overflow-hidden rounded-3xl bg-white p-1.5 shadow-[0_24px_60px_-18px_rgb(15_16_19/.35)]">{hits.map((h, i) => <li key={h.slug} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); setOpen(false); router.push(`/product/${h.slug}/`); }} style={{ animationDelay: `${Math.min(i, 5) * 30}ms` }} className={`suggest-in flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-2xl px-3.5 py-2 text-[.9375rem] leading-snug transition-colors duration-150 ${i === at ? "bg-redt" : "hover:bg-soft"}`}><span>{h.name}</span><span className="shrink-0 font-medium">{h.price}</span></li>)}</ul>}
  </form>;
}
