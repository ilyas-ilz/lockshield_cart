"use client";
import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { usePop, useReset } from "./pop";
export type Opt = { v: string; l: string; note?: string; sub?: boolean };
type P = { options: Opt[]; name?: string; id?: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; label?: string; labelledBy?: string; describedBy?: string; placeholder?: string; required?: boolean; disabled?: boolean; invalid?: boolean; className?: string; before?: string };
/** Our own dropdown. Arrow keys, typing a letter, Enter and Escape all work; lists longer than nine get a search box. */
export function Select({ options, name, id, value, defaultValue, onChange, label, labelledBy, describedBy, placeholder = "Choose", required, disabled, invalid, className = "input", before }: P) {
  const first = defaultValue ?? (required || options.some((o) => o.v === "") ? "" : options[0]?.v ?? ""), [own, setOwn] = useState(first), cur = value ?? own, uid = useId(), list = `${uid}l`;
  const { btn, box, open, setOpen, close } = usePop(200), [q, setQ] = useState(""), [at, setAt] = useState(0), find = useRef<HTMLInputElement>(null), typed = useRef({ s: "", t: 0 });
  const long = options.length > 9, w = q.trim().toLowerCase(), shown = w ? options.filter((o) => o.l.toLowerCase().includes(w)) : options, on = options.find((o) => o.v === cur);
  useReset(btn, () => setOwn(first));
  useEffect(() => { if (!open) return; setQ(""); setAt(Math.max(0, options.findIndex((o) => o.v === cur))); if (long && innerWidth >= 640) find.current?.focus({ preventScroll: true }); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) box.current?.querySelector(`[data-at="${at}"]`)?.scrollIntoView({ block: "nearest" }); }, [at, open, box]);
  const pick = (o?: Opt) => { if (!o) return; setOwn(o.v); close(); if (o.v !== cur) onChange?.(o.v); };
  const keys = (e: React.KeyboardEvent) => {
    const n = shown.length, inFind = e.target === find.current;
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); setOpen(true); return; } }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(n - 1, a + 1)); return; }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(0, a - 1)); return; }
    else if (e.key === "Home" && !inFind) { e.preventDefault(); setAt(0); return; }
    else if (e.key === "End" && !inFind) { e.preventDefault(); setAt(n - 1); return; }
    else if (e.key === "Enter" || (e.key === " " && !inFind)) { e.preventDefault(); pick(shown[at]); return; }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    else if (e.key === "Tab") { setOpen(false); return; }
    if (!inFind && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { const t = typed.current, now = Date.now(); t.s = (now - t.t > 700 ? "" : t.s) + e.key.toLowerCase(); t.t = now; const i = shown.findIndex((o) => o.l.trim().toLowerCase().startsWith(t.s)); if (i >= 0) { if (open) setAt(i); else pick(shown[i]); } }
  };
  const aria = labelledBy ? { "aria-labelledby": labelledBy } : { "aria-label": label };
  return <span className="relative block min-w-0" onKeyDown={keys}>
    {name && <input name={name} value={cur} required={required} disabled={disabled} onChange={() => {}} onFocus={() => btn.current?.focus()} data-kind="choice" tabIndex={-1} aria-hidden className="pointer-events-none absolute inset-0 size-full opacity-0" />}
    <button ref={btn} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={list} aria-activedescendant={open ? `${uid}${at}` : undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy} {...aria} disabled={disabled} onClick={() => setOpen(!open)} className={`${className} relative flex items-center gap-2 text-left disabled:opacity-60 ${open ? "!border-ink" : ""}`}>
      {before && <span className="shrink-0 font-normal text-mut">{before}</span>}<span className={`min-w-0 flex-1 truncate ${on ? "" : "text-mut"}`}>{on?.l.trim() ?? placeholder}</span><ChevronDown size={18} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} /></button>
    {open && <div ref={box} popover="manual" className="pop-box">
      <p className="px-3.5 pt-2 pb-1 text-lg font-semibold sm:hidden">{label ?? before ?? placeholder}</p>
      {long && <div className="sticky top-0 z-10 bg-white p-1"><span className="flex items-center gap-2 rounded-xl bg-soft px-3"><Search size={17} aria-hidden className="shrink-0 text-mut" /><input ref={find} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} aria-label="Search this list" aria-controls={list} aria-activedescendant={`${uid}${at}`} placeholder="Search" autoComplete="off" className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none sm:text-[.9375rem]" /></span></div>}
      <ul id={list} role="listbox" {...aria}>{shown.map((o, i) => <li key={o.v} id={`${uid}${i}`} data-at={i} role="option" aria-selected={o.v === cur} onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== at) setAt(i); }} onClick={(e) => { e.preventDefault(); pick(o); }} className={`relative flex min-h-12 cursor-pointer items-center gap-3 rounded-xl py-2 pr-3 text-base leading-snug transition-colors duration-150 motion-reduce:transition-none sm:min-h-10.5 sm:text-[.9375rem] ${o.sub ? "pl-7" : "pl-3.5"} ${o.v === cur ? `bg-redt font-semibold text-red before:absolute before:top-1/2 before:left-0 before:h-5 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-red ${i === at ? "bg-peach" : ""}` : i === at ? "bg-soft text-ink" : "text-ink"}`}><span className="min-w-0 flex-1">{o.l.trim()}</span>{o.note && <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-xs font-normal tabular-nums ${o.v === cur ? "bg-white/70 text-deep" : "bg-soft text-mut"}`}>{o.note}</span>}{o.v === cur && <Check size={18} aria-hidden className="shrink-0 text-red" />}</li>)}</ul>
      {!shown.length && <p className="px-3.5 py-3 text-mut">Nothing found</p>}</div>}</span>;
}
/** A label with the dropdown under it. */
export function SelectField({ label, wrap = "", ...p }: Omit<P, "labelledBy"> & { label: string; wrap?: string }) { const id = useId(); return <div className={`flex min-w-0 flex-col gap-1.5 ${wrap}`}><span id={id} className="text-[.9375rem] font-medium">{label}</span><Select {...p} label={label} labelledBy={id} /></div>; }
