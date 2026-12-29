import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { waitTone, wait } from "@/core/crm";
import { waLink } from "@/core/whatsapp-link";
import { PAGE_SIZES, pageList, showingRange } from "@/core/paging";
const TINT = ["#fbe1ef", "#dbe9fb", "#d9f1e2", "#fdeac6", "#e6e0fa", "#d5f0f2", "#ffe0dc", "#e9e9ed"];
export function Avatar({ name, size = 28 }: { name: string | null | undefined; size?: number }) {
  if (!name) return <span aria-hidden title="No owner yet" className="inline-grid shrink-0 place-items-center rounded-full border border-dashed border-[#9aa1aa] bg-soft font-bold text-mut" style={{ width: size, height: size, fontSize: Math.round(size * 0.46) }}>?</span>;
  const h = [...name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7); return <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full font-bold" style={{ width: size, height: size, background: TINT[h % 8], fontSize: Math.round(size * 0.43) }}>{name[0]!.toUpperCase()}</span>;
}
export const Who = ({ name }: { name: string | null | undefined }) => <span className="inline-flex items-center gap-2 whitespace-nowrap"><Avatar name={name} />{name ?? "No owner"}</span>;
const K = { n: "bg-[#eceef1] text-ink", g: "bg-greent text-green", a: "bg-warnt text-warn", r: "bg-redt text-bad", b: "bg-bluet text-blue" } as const;
export type Tone = keyof typeof K;
export const Chip = ({ t, k = "n" }: { t: string; k?: Tone }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-[.8125rem] font-semibold whitespace-nowrap ${K[k]}`}>{t}</span>;
/** How long somebody has waited, coloured by how late the answer is. */
export const Wait = ({ since, limit }: { since: Date | string; limit?: number }) => <Chip t={wait(since)} k={waitTone(since, limit)} />;
/** Call and WhatsApp in one tap, from any list. */
export const Reach = ({ phone, name, staff }: { phone: string; name: string; staff: string }) => <span className="flex gap-1.5"><a href={`tel:${phone}`} aria-label={`Call ${name}`} title="Call" className="press grid size-10 place-items-center rounded-full bg-[#eceef1] hover:bg-[#dfe2e7]"><Phone size={17} aria-hidden /></a><a href={waLink(phone, `Hello ${name}, this is ${staff} from Lock Shield Cart.`)} target="_blank" rel="noopener" aria-label={`WhatsApp ${name}`} title="WhatsApp" className="press grid size-10 place-items-center rounded-full bg-greent text-green hover:bg-[#c3ecd5]"><MessageCircle size={17} aria-hidden /></a></span>;
const TONE: Record<string, Tone> = { New: "b", Contacted: "n", Quoted: "a", Won: "g", Lost: "n", Confirmed: "b", Preparing: "a", Delivered: "g", Cancelled: "n", Draft: "n", Issued: "b", Paid: "g", Overdue: "r", "Part paid": "a", Credited: "n", Sent: "b", Accepted: "g", Declined: "n", "To do": "n", Doing: "b", "Waiting on someone": "a", Done: "g", Live: "g", Hidden: "n" };
export const Status = ({ s }: { s: string }) => <Chip t={s} k={TONE[s] ?? "n"} />;
export const Panel = ({ title, more, children, className = "", id }: { title?: React.ReactNode; more?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) => <section id={id} className={`min-w-0 overflow-hidden rounded-card border border-line bg-white ${className}`}>{title && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 pt-3 pb-2 sm:px-4"><h2 className="text-[1.0625rem] leading-tight font-semibold tracking-tight">{title}</h2>{more}</div>}{children}</section>;
export const Pad = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <div className={`px-3.5 pb-4 sm:px-4 ${className}`}>{children}</div>;
export const More = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="u-slide inline-flex min-h-9 items-center text-sm font-semibold [--u-bottom:.45rem]">{children}</Link>;
export const Top = ({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) => <div className="mb-3.5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 max-lg:[&_.btn]:flex-auto max-lg:[&_form]:basis-full"><div className="min-w-0 flex-1 basis-72"><h1 className="text-[clamp(1.5rem,2vw,1.75rem)] leading-tight font-semibold tracking-[-.03em] break-words">{title}</h1>{sub && <p className="mt-0.5 max-w-[80ch] text-[.9375rem] leading-snug break-words">{sub}</p>}</div>{children && <div className="no-print flex flex-wrap gap-2 max-lg:w-full lg:shrink-0">{children}</div>}</div>;
export type Cell = React.ReactNode; /** On a phone: `bare` shows the value without its name, `off` leaves it out, `side` puts it at the right end of the first line. */
export type Col = { h: string; r?: boolean; w?: boolean; bare?: boolean; off?: boolean; side?: boolean };
/** The first cell may be a link with class "row"; it then covers the whole row for the pointer. */
export function Table({ cols, rows, empty = "Nothing here yet" }: { cols: Col[]; rows: { key: string; cells: Cell[] }[]; empty?: React.ReactNode }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return <div className="overflow-x-auto"><table className={`at ${cols.some((c) => c.side) ? "sided" : ""}`}><thead><tr>{cols.map((c, i) => <th key={i} scope="col" className={c.r ? "r" : ""}>{c.h || <span className="sr-only">Actions</span>}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i} data-l={(!cols[i]!.bare && !cols[i]!.side && cols[i]!.h) || undefined} className={`${cols[i]!.r ? "r" : ""} ${cols[i]!.w ? "w" : ""} ${cols[i]!.side ? "side" : ""} ${cols[i]!.off ? "max-md:!hidden" : ""}`}>{c}</td>)}</tr>)}</tbody></table></div>;
}
export const RowLink = ({ href, children, sub }: { href: string; children: React.ReactNode; sub?: React.ReactNode }) => <div className="min-w-0"><Link href={href} className="row font-semibold hover:underline max-md:-my-1 max-md:block max-md:py-1.5 max-md:leading-snug"><span className="max-md:line-clamp-2">{children}</span></Link>{sub && <div className="text-sm text-mut max-md:line-clamp-1">{sub}</div>}</div>;
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-3.5 pt-1 pb-4 text-mut sm:px-4">{children}</p>;
/** Filter links. The address holds the filter, so a list can be shared or bookmarked. */
export const Tabs = ({ items, label }: { items: { l: string; href: string; on: boolean; n?: number }[]; label: string }) => <nav aria-label={label} className="no-bar no-print -mx-3 mb-2.5 flex flex-nowrap gap-1 overflow-x-auto scroll-px-3 px-3 pb-0.5 lg:mx-0 lg:scroll-px-0 lg:px-0">{items.map((i) => <Link key={i.l} href={i.href} aria-current={i.on ? "true" : undefined} className={`press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[.9375rem] whitespace-nowrap lg:min-h-9 lg:px-3 ${i.on ? "bg-[#e2e4e9] font-semibold" : "font-medium text-[#4a4d55] hover:bg-soft"}`}>{i.l}{i.n !== undefined && <span className="font-normal text-mut">{i.n}</span>}</Link>)}</nav>;
/** Page links under a list. Pass total and per for "Showing 1–25 of 340"; pass perHref for the 25/50/100 row choice. The count, Previous/Next (disabled on a single page) and row choice stay visible even for a small list, so staff can see pagination is working — e.g. "Showing 1–2 of 2". Without a total it shows the rows on this page and "Page 2 of 5" instead. */
export function Pager({ page, pages, href, total, per, count, perHref }: { page: number; pages: number; href: (n: number) => string; total?: number; per?: number; count?: number; perHref?: (n: number) => string }) {
  if (pages < 2 && total === undefined && count === undefined) return null;
  const c = "press grid h-11 min-w-11 place-items-center rounded-full px-2 font-medium" , range = total !== undefined && per ? showingRange(page, per, total) : null, from = range ? range.from : count ? (page - 1) * (per ?? count) + 1 : 0, to = range ? range.to : count ? from + count - 1 : 0;
  return <div className="mt-3.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <p className="text-sm text-mut">{total !== undefined ? (total ? `Showing ${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}` : "Showing 0 of 0") : count ? `Showing ${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} · Page ${page} of ${pages}` : `Page ${page} of ${pages}`}</p>
    {(pages > 1 || total !== undefined) && <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 ? <Link href={href(page - 1)} rel="prev" className={`${c} px-3 hover:bg-soft`}>Previous</Link> : <span aria-disabled="true" className={`${c} px-3 text-mut opacity-50`}>Previous</span>}
      {pageList(page, pages).map((n, i) => n === null ? <span key={"g" + i} className="grid h-11 place-items-center" aria-hidden>…</span> : <Link key={n} href={href(n)} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} className={`${c} ${n === page ? "bg-[#e2e4e9] font-semibold" : "hover:bg-soft"}`}>{n}</Link>)}
      {page < pages ? <Link href={href(page + 1)} rel="next" className={`${c} px-3 hover:bg-soft`}>Next</Link> : <span aria-disabled="true" className={`${c} px-3 text-mut opacity-50`}>Next</span>}
    </nav>}
    {perHref && per && <p className="flex items-center gap-1 text-sm text-mut">Rows {PAGE_SIZES.map((n) => <Link key={n} href={perHref(n)} aria-current={n === per ? "true" : undefined} aria-label={`${n} rows per page`} className={`press grid h-11 min-w-11 place-items-center rounded-full px-2 font-medium ${n === per ? "bg-[#e2e4e9] font-semibold text-ink" : "hover:bg-soft"}`}>{n}</Link>)}</p>}
  </div>;
}
export const KV = ({ items }: { items: [string, React.ReactNode][] }) => <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[.9375rem]">{items.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => <div key={k} className="contents"><dt className="text-mut">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl>;
export const Meter = ({ v, max, k = "bg-[#868d98]" }: { v: number; max: number; k?: string }) => <span className="block h-2 overflow-hidden rounded-full bg-soft"><span className={`bar-x block h-full rounded-full ${k}`} style={{ width: `${max ? Math.max(2, (v / max) * 100) : 0}%` }} /></span>;
const TZ = "Asia/Dubai";
export const when = (d: Date | string | null | undefined) => { if (!d) return ""; const x = new Date(d), n = new Date(), k = (y: Date) => y.toLocaleDateString("en-CA", { timeZone: TZ }), t = x.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ }); return k(x) === k(n) ? `Today, ${t}` : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(x.getFullYear() !== n.getFullYear() && { year: "numeric" }), timeZone: TZ }) + `, ${t}`; };
export const date = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }) : "");
/** For date inputs, in Dubai time. */
export const isoDay = (d: Date | string | null | undefined) => (d ? new Date(d).toLocaleDateString("en-CA", { timeZone: TZ }) : "");
