import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Check, FileText, MessageCircle } from "lucide-react";
import { Crumbs, Head } from "@/components/store/bits";
import { BuyBox } from "@/components/store/cart-bits";
import { Gallery } from "@/components/store/gallery";
import { Grid } from "@/components/store/product-card";
import { JsonLd } from "@/components/ui/json-ld";
import { text } from "@/core/html";
import { aed } from "@/core/money";
import { breakdown, effectiveVat, vatNote, type Vat } from "@/core/pricing";
import { imageUrl } from "@/core/media-url";
import { shortGroup, splitSpecs } from "@/core/shelf";
import { isAvailable, maxQty, showQty, stockLabel } from "@/core/stock";
import type { Product } from "@/server/types";
import { waLink } from "@/core/whatsapp-link";
import { getBrand, getProduct, getProductTrail, getRelated, getSettings } from "@/server/cached";
import { abs, pageMeta, productLd } from "@/server/seo";
export const revalidate = 3600;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await getProduct(decodeURIComponent((await params).slug)); if (!p) return {};
  const about = text(p.summaryHtml || p.descriptionHtml).slice(0, 200);
  return pageMeta({ title: p.seo.title || `${p.name} | Lock Shield Cart`, description: p.seo.description || (about.length > 60 ? about : `${p.name}${p.priceFils ? `, ${aed(p.priceFils)}` : ""}. Order online in the UAE and confirm on WhatsApp. ${about}`), path: `/product/${p.slug}/`, image: p.images[0]?.key, type: "product" });
}
export default async function ProductPage({ params }: P) {
  const p = await getProduct(decodeURIComponent((await params).slug)); if (!p) notFound();
  const [s, trail, more, brand] = await Promise.all([getSettings(), getProductTrail(p.categoryIds), getRelated(p._id, p.categoryIds), p.brandSlug ? getBrand(p.brandSlug) : null]);
  const sd = { showStockQty: s.showStockQtyDefault, lowStockAt: s.defaultLowStockAt }, label = stockLabel(p, sd), buy = p.priceFils !== null && isAvailable(p), wa = waLink(s.whatsapp, `Hello Lock Shield Cart, I have a question about ${p.name}\n${abs(`/product/${p.slug}/`)}`), quote = `/request-a-quote/?about=${encodeURIComponent(p.name)}`, sheet = waLink(s.whatsapp, `Hello Lock Shield Cart, please send the datasheet for ${p.name}${p.sku ? ` (${p.sku})` : ""}`);
  const spec = splitSpecs(p.descriptionHtml && p.descriptionHtml !== p.summaryHtml ? p.descriptionHtml : ""), last = trail.at(-1), rows: [string, React.ReactNode][] = [["Part number", p.sku], ["Brand", p.brand && (brand ? <Link href={`/brand/${brand.path}/`} className="-my-1 inline-flex min-h-11 items-center font-medium text-red hover:underline">{p.brand}</Link> : p.brand)], ["Category", last && <Link href={`/product-category/${last.path}/`} className="-my-1 inline-flex min-h-11 items-center font-medium text-red hover:underline">{shortGroup(last.name)}</Link>], ["Availability", isAvailable(p) ? label : "Out of stock, ask us for a date"], ...spec.rows.filter(([k]) => !/^(brand|sku|part number|category|availability)$/i.test(k.trim()))];
  /* The text stands in the middle column under the details, so a product with few details leaves no hole. */
  const about = [p.summaryHtml, spec.rest || (p.summaryHtml ? "" : p.descriptionHtml)].filter((h): h is string => !!h && !!text(h).trim());
  return <><Crumbs items={[...trail.map((t) => ({ name: shortGroup(t.name), path: `/product-category/${t.path}/` })), { name: p.name, path: `/product/${p.slug}/` }]} /><main>
    <section className="wrap grid gap-3 pt-0.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_20rem] lg:items-start lg:gap-6"><div className="lg:sticky lg:top-4"><Gallery images={p.images} name={p.name} /></div>
      <div className="contents lg:block"><div><h1 className="text-[clamp(1.3rem,1.9vw,1.75rem)] leading-[1.15] font-semibold tracking-[-.025em]">{p.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 lg:hidden"><Price p={p} vat={effectiveVat(p, s)} /><Stock label={label} on={isAvailable(p)} /></div>
        </div>
        <div className="max-lg:order-last lg:mt-3"><h2 className="sr-only">Details</h2><div className="flex flex-wrap items-stretch gap-1.5"><dl className="contents">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="inline-flex min-h-11 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full bg-soft px-3.5 py-1 text-sm"><dt className="text-mut">{k}</dt><dd className="font-medium break-words">{v}</dd></div>)}</dl><a href={sheet} data-wa="datasheet" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-soft px-3.5 py-1.5 text-sm font-medium transition-colors hover:bg-grey"><FileText size={16} aria-hidden />Ask for the datasheet</a></div>
          {about.length > 0 && <div className="mt-4"><h2 className="mb-1 text-lg font-semibold">About this product</h2>{about.map((h, i) => <div key={i} className="prose mb-2.5 max-w-[68ch] leading-[1.6] [&_li]:my-0.5" dangerouslySetInnerHTML={{ __html: h }} />)}</div>}</div></div>
      <div className="flex flex-col gap-3 rounded-card bg-soft p-4 lg:sticky lg:top-4"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 max-lg:hidden"><Price p={p} vat={effectiveVat(p, s)} /><Stock label={label} on={isAvailable(p)} /></div>
        {buy ? <BuyBox id={p._id} name={p.name} wa={wa} priceFils={p.priceFils!} {...effectiveVat(p, s)} maxQty={showQty(p, { showStockQty: s.showStockQtyDefault }) ? maxQty(p) : null} imgSrc={p.images[0] ? imageUrl(p.images[0].key, 320) : null}><Link href={quote} rel="nofollow" className="btn btn-white min-h-12 flex-1">Bulk price</Link><a href={wa} data-wa="product" target="_blank" rel="noopener" className="btn btn-white min-h-12 flex-1 max-lg:hidden"><MessageCircle size={19} aria-hidden className="text-wa" />WhatsApp</a></BuyBox>
          : <><div className="flex flex-col gap-2.5 max-lg:hidden"><Link href={quote} rel="nofollow" className="btn btn-red min-h-12"><FileText size={19} aria-hidden />Get a price</Link><a href={wa} data-wa="product" target="_blank" rel="noopener" className="btn btn-wa min-h-12"><MessageCircle size={19} aria-hidden />Ask on WhatsApp</a></div><div className="bar-float gap-2 lg:hidden"><a href={wa} data-wa="product" target="_blank" rel="noopener" className="btn btn-wa min-h-13 flex-1"><MessageCircle size={18} aria-hidden />WhatsApp</a><Link href={quote} rel="nofollow" className="btn btn-red min-h-13 flex-[1.4]">Get a price</Link></div></>}
        <ul className="flex flex-col gap-1.5 text-[.95rem] leading-snug">{s.productPoints.map((x) => <li key={x} className="flex items-start gap-2"><Check size={17} aria-hidden className="mt-0.5 shrink-0 text-green" />{x}</li>)}</ul></div></section>
    {more.length > 0 && <section className="wrap rise pt-5 lg:pt-6"><Head title="More like this" more={last ? "See all" : undefined} href={last ? `/product-category/${last.path}/` : undefined} /><Grid items={more} row /></section>}</main><JsonLd data={productLd(p, s)} /></>;
}
/* Price/VAT display only (layout work is separate): listed price, its VAT treatment, and the with-VAT amount. */
const Price = ({ p, vat }: { p: Pick<Product, "priceFils" | "wasFils">; vat: Vat }) => p.priceFils === null ? <p className="h-title">Price on request</p> : <p><strong className="text-[1.8rem] leading-none font-semibold tracking-[-.04em]">{aed(p.priceFils)}</strong> <span className="whitespace-nowrap">{vatNote(vat)}</span>{p.wasFils && p.wasFils > p.priceFils && <s className="ml-2 text-mut">{aed(p.wasFils)}</s>}{vat.vatBps > 0 && !vat.pricesIncludeVat && <span className="block text-sm whitespace-nowrap text-mut">{aed(breakdown(p.priceFils, vat).grossFils)} incl. VAT</span>}</p>;
const Stock = ({ label, on }: { label: string; on: boolean }) => <span className={`font-semibold ${on ? "text-green" : "text-warn"}`}>{on ? label : "Out of stock, ask us for a date"}</span>;
