"use client";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
export type DockItem = { label: string; icon: LucideIcon; href?: string; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; on: boolean; badge?: number; main?: boolean; target?: string };
/** Floating phone menu. The highlight slides to the current item; `main` is the raised red action. */
export function Dock({ items, label }: { items: DockItem[]; label: string }) {
  const at = items.findIndex((i) => i.on && !i.main);
  /* Narrow phones: five items share ~290px, so labels stay on one line at a step smaller
     and the bar takes the full width instead of wrapping "Get quote" under its icon. */
  return <nav aria-label={label} className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-30 px-2 pb-[max(.75rem,env(safe-area-inset-bottom))] min-[361px]:px-3 lg:hidden"><ul className="pointer-events-auto relative mx-auto grid max-w-md auto-cols-fr grid-flow-col rounded-[1.75rem] border border-line bg-white/95 px-1.5 shadow-[0_14px_38px_-10px_rgb(15_16_19/.38)] supports-[backdrop-filter]:bg-white/93 supports-[backdrop-filter]:backdrop-blur-xl">
    {at >= 0 && <li aria-hidden className="pointer-events-none absolute inset-y-1.5 left-1.5" style={{ width: `calc((100% - .75rem) / ${items.length})` }}><span className="dock-on block size-full px-0.5" style={{ "--at": at } as React.CSSProperties}><span className="block size-full rounded-[1.3rem] bg-redt" /></span></li>}
    {items.map((i) => { const I = i.icon, inner = i.main ? <><span className="-mt-6 grid size-12 place-items-center rounded-full border-4 border-white bg-red text-white transition-transform group-active:scale-90"><I size={23} aria-hidden /></span><span className="whitespace-nowrap">{i.label}</span></> : <><span {...(i.target ? { "data-cart-icon": "" } : {})} className="relative inline-flex transition-transform duration-200 group-active:scale-85"><I size={22} strokeWidth={i.on ? 2.4 : 2} aria-hidden />{!!i.badge && <span data-cart-badge className="absolute -top-2 left-3 min-w-4.5 rounded-full bg-red px-1 text-center text-[.6875rem] leading-4.5 whitespace-nowrap text-white ring-2 ring-white max-[360px]:left-2">{i.badge > 99 ? "99+" : i.badge}</span>}</span><span className="whitespace-nowrap">{i.label}</span></>, cls = `group relative flex h-16 w-full flex-col items-center justify-center gap-1 rounded-[1.3rem] text-[.75rem] leading-none font-semibold transition-colors max-[360px]:text-[.6875rem] ${i.on ? "text-deep" : "text-mut"}`;
      return <li key={i.label}>{i.href ? <Link href={i.href} aria-current={i.on ? "page" : undefined} className={cls}>{inner}</Link> : <button type="button" data-cart-target={i.target} onClick={i.onClick} className={cls}>{inner}</button>}</li>; })}</ul></nav>;
}
