import Link from "@/components/link";
import { CheckCircle2, Clock3, MessageCircle } from "lucide-react";
import { aed } from "@/core/money";
import { breakdown } from "@/core/pricing";
import { imageUrl } from "@/core/media-url";
import type { ProductCard as Card } from "@/server/types";
import { Pic } from "../ui/pic";
import { AddButton } from "./cart-bits";
import { CompareButton } from "./compare-bits";
const compareItem = (p: Card) => ({ id: p._id, slug: p.slug, name: p.name, imgKey: p.image?.key ?? null });
/* Display-only brand dedupe: "Notifier by Honeywell" + "Notifier FSP-951" reads once.
   DB title/H1/SEO untouched. Only the real brand field is shown/stripped — guessing
   a brand from the first title word made related-product titles inconsistent. */
function display(p: Card) {
  const brand = p.brand ?? "", brandFirst = brand.split(/\s+/)[0] ?? "";
  const short = !brand ? p.name : p.name.toLowerCase().startsWith(brand.toLowerCase() + " ") ? p.name.slice(brand.length + 1) : brandFirst.length > 2 && p.name.toLowerCase().startsWith(brandFirst.toLowerCase() + " ") ? p.name.slice(brandFirst.length + 1) : p.name;
  return { brand, short: short || p.name };
}
function Price({ p }: { p: Card }) {
  const split = p.priceFils === null ? null : breakdown(p.priceFils, { vatBps: p.vatBps, pricesIncludeVat: p.pricesIncludeVat });
  const vatParts = !split ? null : p.vatBps <= 0 ? ["No VAT"] : p.pricesIncludeVat
    ? ["incl. VAT", `(${p.vatBps / 100}%)`, "·", aed(split.netFils), "before VAT"]
    : [aed(split.grossFils), "incl. VAT", `(${p.vatBps / 100}%)`];
  /* The VAT line is two lines in a narrow card and one in a wide one; reserving both
     lines (and the same space when there is no price) keeps every card in a shelf the
     same height, so stock and the button line up instead of stepping up and down. */
  return <><strong className="mt-1 flex min-h-7 min-w-0 items-start text-lg leading-tight font-semibold tracking-tight break-words">{p.priceFils === null ? "Ask for price" : aed(p.priceFils)}</strong>
    {vatParts ? <span className="flex h-[2.75em] min-w-0 flex-wrap content-start gap-x-1 overflow-hidden text-[.75rem] leading-snug text-mut">{vatParts.map((part, i) => <span key={`${part}-${i}`} className="whitespace-nowrap">{part}</span>)}</span> : <span aria-hidden className="h-[2.75em] text-[.75rem] leading-snug" />}
    <span title={p.stockLabel} className={`mt-1 flex h-5 min-w-0 items-center gap-1.5 overflow-hidden text-[.8125rem] leading-tight font-medium whitespace-nowrap ${p.stockState === "in" ? "text-green" : "text-warn"}`}>
      {p.stockState === "out" ? <Clock3 size={15} aria-hidden className="shrink-0" /> : <CheckCircle2 size={15} aria-hidden className="shrink-0" />}<span className="truncate">{p.stockLabel}</span></span></>;
}
function Action({ p }: { p: Card }) {
  if (p.priceFils !== null && p.inStock) return <AddButton id={p._id} name={p.name} maxQty={p.maxQty} imgSrc={p.image ? imageUrl(p.image.key, 320) : null} />;
  return <Link rel="nofollow" href={`/request-a-quote/?about=${encodeURIComponent(p.name)}`} aria-label={`Get a quote: ${p.name}`} className="btn btn-tint w-full !min-h-11 !rounded-xl !px-3 text-[.9375rem]"><MessageCircle size={17} aria-hidden />{p.priceFils === null ? "Get a Quote" : "Request Availability"}</Link>;
}
export function ProductCard({ p, first, tint = "bg-soft", rise }: { p: Card; first?: boolean; tint?: string; rise?: boolean }) {
  const { brand, short } = display(p);
  return <article className={`tap lift relative flex h-full min-w-0 flex-col rounded-2xl border border-line bg-white p-2.5 shadow-[0_1px_2px_rgb(15_16_19/.04)] transition-shadow duration-200 hover:shadow-[0_14px_30px_-18px_rgb(15_16_19/.35)] ${rise ? "rise" : ""}`}>
    <Link href={`/product/${p.slug}/`} tabIndex={-1} aria-hidden className={`block aspect-square overflow-hidden rounded-xl px-3 pt-3 pb-4 ${tint}`}>{p.image ? <Pic k={p.image.key} alt="" first={first} sizes="(max-width: 767px) 45vw, (max-width: 1279px) 23vw, 230px" className="size-full object-contain mix-blend-multiply" /> : <span className="grid size-full place-items-center text-sm text-mut">No photo yet</span>}</Link>
    <CompareButton item={compareItem(p)} className="absolute top-4 right-4 z-10" />
    <div className="flex flex-1 flex-col px-1 pt-2.5 pb-1">
      {/* Brand and model lines are always reserved: a missing brand or a model that
          wraps to a second line must not shift the title and price against its
          neighbours. The model wraps (long codes break anywhere) instead of being
          cut off with an ellipsis in a narrow related-product card. */}
      {brand ? <span className="h-4 truncate text-xs leading-tight font-medium tracking-wide text-mut uppercase" title={brand}>{brand}</span> : <span aria-hidden className="h-4 text-xs leading-tight">&nbsp;</span>}
      <h3 className="mt-0.5 h-[2.6em] overflow-hidden text-[.9375rem] leading-[1.3]"><Link href={`/product/${p.slug}/`} className="line-clamp-2 hover:underline">{short}</Link></h3>
      {p.sku ? <span className="mt-0.5 line-clamp-2 h-[2.5em] overflow-hidden text-[.8125rem] leading-tight text-mut [overflow-wrap:anywhere]" title={p.sku}>Model: {p.sku}</span> : <span aria-hidden className="mt-0.5 h-[2.5em] text-[.8125rem] leading-tight" />}
      <Price p={p} />
      <span className="mt-auto flex min-h-11 items-stretch pt-2.5 [&>*]:w-full"><Action p={p} /></span>
    </div></article>;
}
function ProductRow({ p, first }: { p: Card; first?: boolean }) {
  const { brand, short } = display(p);
  return <article className="tap flex min-w-0 flex-wrap gap-3 rounded-2xl border border-line bg-white p-2.5 shadow-[0_1px_2px_rgb(15_16_19/.04)] sm:gap-4 sm:p-3">
    <Link href={`/product/${p.slug}/`} tabIndex={-1} aria-hidden className="block aspect-square w-28 shrink-0 overflow-hidden rounded-xl bg-soft px-2 pt-2 pb-3 sm:w-36">{p.image ? <Pic k={p.image.key} alt="" first={first} sizes="144px" className="size-full object-contain mix-blend-multiply" /> : <span className="grid size-full place-items-center text-sm text-mut">No photo yet</span>}</Link>
    <div className="flex min-w-0 flex-1 flex-col py-1">
      {brand && <span className="text-xs font-medium tracking-wide text-mut uppercase">{brand}</span>}
      <h3 className="mt-0.5 text-base leading-snug font-medium"><Link href={`/product/${p.slug}/`} className="line-clamp-2 hover:underline">{short}</Link></h3>
      {p.sku && <span className="mt-0.5 truncate text-[.8125rem] text-mut" title={p.sku}>Model: {p.sku}</span>}
      <Price p={p} />
    </div>
    <div className="flex w-full shrink-0 items-center gap-2 self-end sm:w-56"><CompareButton item={compareItem(p)} /><span className="min-w-0 flex-1"><Action p={p} /></span></div>
  </article>;
}
/** `row`: homepage shelf. Otherwise listing grid (5 across on wide screens) plus a list
    view; the toolbar toggle flips data-view on the listing wrapper, CSS shows one. */
export const Grid = ({ items, row }: { items: Card[]; row?: boolean }) => row
  ? <div className="no-bar -mx-4 -mt-1 flex snap-x items-stretch scroll-px-4 gap-2.5 overflow-x-auto px-4 pt-1 pb-1 *:h-auto *:w-[62%] *:shrink-0 *:snap-start sm:*:w-[42%] md:*:w-[31%] xl:mx-0 xl:grid xl:grid-flow-col xl:auto-cols-fr xl:items-stretch xl:gap-3.5 xl:overflow-visible xl:px-0 xl:*:w-auto">{items.map((p, i) => <ProductCard key={p._id} p={p} first={i < 4} />)}</div>
  : <><div className="view-grid grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{items.map((p, i) => <ProductCard key={p._id} p={p} first={i < 2} rise />)}</div>
    <div className="view-list hidden flex-col gap-2.5">{items.map((p, i) => <ProductRow key={p._id} p={p} first={i < 2} />)}</div></>;
