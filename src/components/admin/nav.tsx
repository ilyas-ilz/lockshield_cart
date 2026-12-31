"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Boxes, ChartColumn, ChevronLeft, Ellipsis, FileText, House, Inbox, LayoutTemplate, ListChecks, MessageSquareText, Plus, Receipt, Settings, Tag, Users, X } from "lucide-react";
import { Dock } from "../ui/dock";
import { placeOf, type Menu, type MenuItem } from "@/core/access";
const I: Record<string, typeof House> = { home: House, board: MessageSquareText, inbox: Inbox, tasks: ListChecks, users: Users, box: Boxes, file: FileText, receipt: Receipt, tag: Tag, layout: LayoutTemplate, chart: ChartColumn, gear: Settings };
export type Counts = Partial<Record<string, number>>;
const MEANING: Record<string, string> = { desk: "without an owner", waiting: "waiting for a reply", tasks: "open tasks for you", orders: "to confirm", carts: "unfinished carts" };
const sum = (i: MenuItem, c: Counts) => i.pages.reduce((n, p) => n + (p.count ? (c[p.count] ?? 0) : 0), 0);
const say = (i: MenuItem, c: Counts) => i.pages.flatMap((p) => (p.count && c[p.count] ? [`${c[p.count]} ${MEANING[p.count]}`] : [])).join(", ");
const Count = ({ n, on }: { n?: number; on?: boolean }) => n ? <span className={`ml-auto min-w-6 shrink-0 rounded-md px-1.5 text-center text-xs leading-5 font-semibold tabular-nums ${on ? "bg-red text-white" : "bg-[#e3e6ea] text-ink"}`}>{n > 99 ? "99+" : n}</span> : null;
function Item({ i, counts, big, on }: { i: MenuItem; counts: Counts; big?: boolean; on: boolean }) {
  const C = I[i.icon]!, what = say(i, counts);
  return <Link href={i.href} aria-current={on ? "page" : undefined} aria-label={what ? `${i.label}, ${what}` : undefined} title={what || undefined} className={`nav-item flex min-w-0 items-center gap-3 rounded-lg px-3 text-[.9375rem] ${big ? "min-h-12 border border-line bg-white" : "min-h-10"} ${on ? "nav-on font-semibold" : "font-medium"}`}><C size={18} strokeWidth={1.9} aria-hidden className="shrink-0" /><span className="min-w-0 truncate">{i.label}</span><Count n={sum(i, counts)} on={on} /></Link>;
}
/** Always the whole menu, in the order the work happens. Nothing opens or closes. */
export function SideNav({ menu, counts }: { menu: Menu; counts: Counts }) {
  const at = placeOf(menu, usePathname())?.item.href;
  return <nav aria-label="Admin" className="flex flex-col gap-3.5">{menu.map((g) => <div key={g.group} className="flex flex-col gap-px">{g.group && <span className="px-3 pb-1 text-[.8125rem] text-mut">{g.group}</span>}{g.items.map((i) => <Item key={i.href} i={i} counts={counts} on={at === i.href} />)}</div>)}</nav>;
}
/** Tabs of the section you are in. On a single record: one step back to its list. */
export function Where({ menu, counts }: { menu: Menu; counts: Counts }) {
  const path = usePathname(), at = placeOf(menu, path), here = useRef<HTMLElement>(null);
  useEffect(() => { const n = here.current, a = n?.querySelector<HTMLElement>("[aria-current]"); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; }, [path]); /* on a phone the open tab is always in view */
  if (!at || path === "/admin/" || /^\/admin\/inbox\/[^/]+/.test(path)) return null;
  if (path !== at.page.href) return <Link href={at.page.href} className="no-print mb-1 -ml-1.5 inline-flex min-h-9 items-center gap-1 rounded-md pr-2.5 text-[.9375rem] font-medium text-mut hover:text-ink"><ChevronLeft size={18} aria-hidden />{at.page.label}</Link>;
  if (at.item.pages.length < 2) return null;
  return <nav ref={here} aria-label={at.item.label} className="where no-bar no-print">{at.item.pages.map((p) => <Link key={p.href} href={p.href} aria-current={p.href === at.page.href ? "page" : undefined}>{p.label}<Count n={p.count && counts[p.count]} on={p.href === at.page.href} /></Link>)}</nav>;
}
/** Start something new from any page. */
export function NewMenu({ items }: { items: { label: string; hint: string; href: string }[] }) {
  const [open, set] = useState(false), box = useRef<HTMLDivElement>(null), path = usePathname(); useEffect(() => set(false), [path]);
  useEffect(() => { if (!open) return; const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) set(false); }; document.addEventListener("pointerdown", out); box.current?.querySelector("a")?.focus(); return () => document.removeEventListener("pointerdown", out); }, [open]);
  return <div ref={box} className="relative" onKeyDown={(e) => { if (e.key === "Escape" && open) { set(false); box.current?.querySelector("button")?.focus(); } }}><button type="button" aria-expanded={open} onClick={() => set(!open)} className="btn btn-red !px-4"><Plus size={18} aria-hidden />New</button>
    {open && <ul className="pop absolute top-full right-0 z-50 mt-1.5 w-72 rounded-card border border-line bg-white p-1.5 shadow-[0_18px_44px_-18px_rgb(21_24_28/.45)]">{items.map((i) => <li key={i.href}><Link href={i.href} className="flex min-h-12 flex-col justify-center rounded-md px-3 py-1.5 leading-snug hover:bg-soft"><strong className="font-semibold">{i.label}</strong><span className="text-sm text-mut">{i.hint}</span></Link></li>)}</ul>}</div>;
}
export function PhoneTabs({ tabs, menu, counts, children }: { tabs: MenuItem[]; menu: Menu; counts: Counts; children: React.ReactNode }) {
  const p = usePathname(), at = placeOf(menu, p)?.item.href, d = useRef<HTMLDialogElement>(null); useEffect(() => { d.current?.close(); }, [p]);
  if (/^\/admin\/inbox\/[^/]+/.test(p)) return null;
  return <><Dock label="Quick links" items={[...tabs.map((t) => ({ label: t.short ?? t.label, href: t.href, icon: I[t.icon]!, on: at === t.href, badge: sum(t, counts) || undefined })), { label: "More", icon: Ellipsis, on: !tabs.some((t) => t.href === at), onClick: () => d.current?.showModal() }]} />
    <dialog ref={d} aria-label="All pages" onClick={(e) => { if (e.target === d.current) d.current.close(); }} className="sheet"><div className="max-h-[82dvh] overflow-y-auto bg-soft p-4 pb-7"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">All pages</h2><button type="button" aria-label="Close" onClick={() => d.current?.close()} className="grid size-11 place-items-center rounded-lg bg-white"><X size={19} aria-hidden /></button></div>{menu.map((g) => <div key={g.group} className="mt-3">{g.group && <span className="block pb-1.5 text-sm text-mut">{g.group}</span>}<div className="grid grid-cols-2 gap-1.5">{g.items.map((i) => <Item key={i.href} i={i} counts={counts} big on={at === i.href} />)}</div></div>)}<div className="mt-4">{children}</div></div></dialog></>;
}
