"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Clock, Mail, Search, SlidersHorizontal, X } from "lucide-react";
import { markChatRead } from "@/server/actions/crm-inbox";
/** Opening a chat marks it read once. The refresh timer re-renders the page, not this effect. */
export function MarkReadOnOpen({ id }: { id: string }) {
  useEffect(() => { const t = setTimeout(() => { void markChatRead(id).catch(() => null); }, 600); return () => clearTimeout(t); }, [id]);
  return null;
}

/** GET search box: the clear button empties the field in place, submitting still sends ?q=. */
export function InboxSearch({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue), input = useRef<HTMLInputElement>(null);
  return <div className="search-shell relative">
    <Search size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-mut" />
    <input ref={input} name="q" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Search name, phone, message or tag" aria-label="Search name, phone, message or tag" className="input !rounded-full !bg-soft pr-11 pl-10.5 focus:!bg-white" />
    {value && <button type="button" aria-label="Clear search" onClick={() => { setValue(""); input.current?.focus(); }} className="press absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-full text-mut hover:bg-grey hover:text-ink"><X size={16} aria-hidden /></button>}
  </div>;
}

/** A filter toggle chip. The state rides in a hidden input, so the GET form is unchanged. */
export function FilterToggle({ name, label, defaultChecked, tone }: { name: string; label: string; defaultChecked: boolean; tone: "red" | "blue" }) {
  const [on, setOn] = useState(defaultChecked), Icon = tone === "red" ? Clock : Mail;
  return <>{on && <input type="hidden" name={name} value="1" />}
    <button type="button" aria-pressed={on} onClick={() => setOn(!on)} className={`press inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${on ? (tone === "red" ? "border-red bg-red text-white shadow-[0_8px_20px_-10px_rgb(211_19_31/.7)]" : "border-blue bg-blue text-white shadow-[0_8px_20px_-10px_rgb(31_70_144/.7)]") : "border-line bg-white text-mut hover:border-field hover:text-ink"}`}>
      <Icon size={15} aria-hidden />{label}
      <span aria-hidden className={`grid size-4.5 place-items-center rounded-full text-[.625rem] ${on ? "bg-white/25 text-white" : "bg-soft text-mut"}`}>{on ? "✓" : "+"}</span>
    </button></>;
}

/** Secondary filters: always open on desktop, one tap away on a phone. */
export function MoreFilters({ active, children }: { active: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press inline-flex min-h-11 items-center gap-1.5 self-start rounded-full bg-soft px-3.5 text-sm font-semibold lg:hidden">
      <SlidersHorizontal size={15} aria-hidden />More filters
      {active > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-red px-1 text-xs font-bold text-white">{active}</span>}
      <ChevronDown size={15} aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
    <div className={`${open ? "pop block" : "hidden"} lg:block`}>{children}</div>
  </>;
}
