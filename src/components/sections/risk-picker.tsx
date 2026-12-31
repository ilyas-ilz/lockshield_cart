"use client";
import Link from "@/components/link";
import { useState } from "react";
import { BG } from "../ui/theme";
import type { Theme } from "@/core/sections";
import { Pic } from "../ui/pic";
type Item = { label: string; name: string; classes: string; href: string; theme: Theme; price: string; image: string | null; alt: string };
export function RiskPicker({ title, note, items, H }: { title: string; note: string; items: Item[]; H: "h1" | "h2" }) {
  const [i, set] = useState(0), x = items[i]!;
  return <div className={`grid grid-cols-[1fr_7.5rem] items-end gap-x-3 rounded-card p-4.5 transition-colors duration-500 lg:grid-cols-[1.5fr_1.2fr_13rem] lg:items-center lg:gap-8 lg:px-7 lg:py-4 ${BG[x.theme]}`}><div className="col-span-full flex flex-col gap-3 lg:col-span-1"><H className="h-title">{title}</H>
    <div role="group" aria-label={title} className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">{items.map((o, n) => <button key={o.label} type="button" aria-pressed={n === i} onClick={() => set(n)} className={`min-h-12 rounded-full px-3 leading-tight font-medium transition-[background-color,transform] active:scale-95 lg:px-5 ${n === i ? "bg-red text-white" : "bg-white text-ink hover:bg-redt"}`}>{o.label}</button>)}</div></div>
    <div aria-live="polite" key={i} className="pop mt-4 flex flex-col items-start gap-2.5 lg:mt-0"><p><strong className="block text-2xl leading-tight font-semibold tracking-tight">{x.name}</strong>{[x.classes, x.price].filter(Boolean).join(", ")}</p>{x.href && <Link href={x.href} className="btn btn-red">See options</Link>}{note && <p className="max-w-[52ch] text-sm">{note}</p>}</div>
    <div className="flex h-40 items-end justify-center lg:h-44">{x.image && <Pic key={x.image} k={x.image} alt={x.alt} sizes="(max-width: 1023px) 120px, 300px" className="pop max-h-full max-w-full object-contain mix-blend-multiply" />}</div></div>;
}
