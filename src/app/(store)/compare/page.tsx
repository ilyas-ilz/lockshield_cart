import type { Metadata } from "next";
import Link from "@/components/link";
import { CheckCircle2, Clock3, FileText, MessageCircle, Scale, X } from "lucide-react";
import { Crumbs } from "@/components/store/bits";
import { AddButton } from "@/components/store/cart-bits";
import { CompareAdopt } from "@/components/store/compare-bits";
import { Pic } from "@/components/ui/pic";
import { COMPARE_MAX, compareHref, parseCompareIds, rowDiffers, specKeys, specValue } from "@/core/compare";
import { imageUrl } from "@/core/media-url";
import { aed } from "@/core/money";
import { breakdown } from "@/core/pricing";
import { waLink } from "@/core/whatsapp-link";
import { getSettings } from "@/server/cached";
import { compareProducts } from "@/server/repos/catalog";
import type { CompareProduct } from "@/server/types";

export const metadata: Metadata = { title: "Compare products | Lock Shield Cart", robots: { index: false, follow: true } };
type P = { searchParams: Promise<{ ids?: string | string[] }> };

const priceText = (p: CompareProduct) => p.priceFils === null ? "Ask for price"
  : `${aed(p.priceFils)}${p.vatBps > 0 ? ` · ${aed(breakdown(p.priceFils, p).grossFils)} incl. VAT (${p.vatBps / 100}%)` : " · No VAT"}`;

/** Shareable compare table: /compare/?ids=12,7,9 — up to three products side by side. */
export default async function ComparePage({ searchParams }: P) {
  const ids = parseCompareIds((await searchParams).ids);
  const [items, s] = await Promise.all([compareProducts(ids), getSettings()]);
  const keys = specKeys(items.map((p) => p.specs));
  const rows: { label: string; values: (string | null)[]; render?: (p: CompareProduct) => React.ReactNode }[] = [
    { label: "Brand", values: items.map((p) => p.brand) },
    { label: "Model / SKU", values: items.map((p) => p.sku) },
    { label: "Category", values: items.map((p) => p.category), render: (p) => p.category && p.categoryPath ? <Link href={`/product-category/${p.categoryPath}/`} className="font-medium text-red hover:underline">{p.category}</Link> : null },
    { label: "Price", values: items.map(priceText), render: (p) => <strong className="text-base font-semibold whitespace-nowrap">{priceText(p)}</strong> },
    { label: "Availability", values: items.map((p) => p.stockLabel),
      render: (p) => <span className={`inline-flex items-center gap-1.5 font-medium ${p.stockState === "in" ? "text-green" : "text-warn"}`}>{p.stockState === "out" ? <Clock3 size={16} aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}{p.stockLabel}</span> },
    ...(keys.length ? keys.map((k) => ({ label: k, values: items.map((p) => specValue(p.specs, k)) }))
      : [{ label: "Specifications", values: items.map(() => null) }]),
  ];
  const without = (id: number) => compareHref(items.filter((p) => p._id !== id).map((p) => p._id));
  return <><Crumbs items={[{ name: "Compare products", path: "/compare/" }]} />
    <CompareAdopt items={items.map((p) => ({ id: p._id, slug: p.slug, name: p.name, imgKey: p.image?.key ?? null }))} />
    <main className="wrap pb-28 lg:pb-16">
      <h1 className="h-page flex items-center gap-2.5"><Scale size={30} aria-hidden className="text-red" />Compare products</h1>
      <p className="mt-1.5 max-w-[68ch] text-mut">Up to {COMPARE_MAX} products side by side. Rows that differ are shaded. Tap the scale button on any product card to add or remove it here.</p>
      {items.length < 2 ? <div className="mt-6 rounded-card border border-line bg-soft p-6 text-center">
          <p className="text-lg font-medium">{items.length === 1 ? "One product picked — add at least one more to compare." : "Nothing to compare yet."}</p>
          <p className="mx-auto mt-1 max-w-[52ch] text-mut">Browse the shop and tap the scale button on two or three products, then View Compare.</p>
          <Link href="/shop/" className="btn btn-red mt-4">Browse products</Link>
        </div>
      : <div className="mt-5 overflow-x-auto rounded-card border border-line">
          <table className="w-full min-w-[42rem] border-collapse text-left text-[.9375rem]">
            <caption className="sr-only">Comparing {items.map((p) => p.name).join(", ")}</caption>
            <thead><tr className="border-b border-line bg-soft">
              <th scope="col" className="sticky left-0 z-10 w-36 bg-soft p-3 align-top font-medium text-mut sm:w-44">Product</th>
              {items.map((p) => <th key={p._id} scope="col" className="min-w-52 p-3 align-top font-normal">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/product/${p.slug}/`} className="block aspect-square w-28 overflow-hidden rounded-xl bg-white px-2 pt-2 pb-3 sm:w-36">
                    {p.image ? <Pic k={p.image.key} alt={p.name} sizes="144px" className="size-full object-contain mix-blend-multiply" /> : <span className="grid size-full place-items-center text-sm text-mut">No photo yet</span>}
                  </Link>
                  <Link href={without(p._id)} aria-label={`Remove from compare: ${p.name}`} title="Remove" className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white transition-colors hover:border-red hover:text-red"><X size={17} aria-hidden /></Link>
                </div>
                {p.brand && <span className="mt-2 block text-xs font-medium tracking-wide text-mut uppercase">{p.brand}</span>}
                <Link href={`/product/${p.slug}/`} className="mt-0.5 block leading-snug font-semibold hover:underline">{p.name}</Link>
              </th>)}
            </tr></thead>
            <tbody>
              {rows.map((row) => { const diff = rowDiffers(row.values); return <tr key={row.label} className="border-b border-line last:border-0">
                <th scope="row" className="sticky left-0 z-10 bg-white p-3 align-top font-medium text-mut">{row.label}</th>
                {items.map((p, i) => <td key={p._id} className={`p-3 align-top break-words ${diff ? "bg-redt/45" : ""}`}>{row.render?.(p) ?? row.values[i] ?? "—"}</td>)}
              </tr>; })}
              <tr className="border-b border-line"><th scope="row" className="sticky left-0 z-10 bg-white p-3 align-top font-medium text-mut">Datasheet</th>
                {items.map((p) => <td key={p._id} className="p-3 align-top"><a href={waLink(s.whatsapp, `Hello Lock Shield Cart, please send the datasheet for ${p.name}${p.sku ? ` (${p.sku})` : ""}`)} data-wa="datasheet" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 font-medium text-red hover:underline"><FileText size={16} aria-hidden />Ask for the datasheet</a></td>)}
              </tr>
              <tr><th scope="row" className="sticky left-0 z-10 bg-white p-3 align-top font-medium text-mut">Order</th>
                {items.map((p) => <td key={p._id} className="p-3 align-top"><div className="flex max-w-56 flex-col gap-2">
                  {p.priceFils !== null && p.inStock
                    ? <AddButton id={p._id} name={p.name} maxQty={p.maxQty} imgSrc={p.image ? imageUrl(p.image.key, 320) : null} />
                    : <Link rel="nofollow" href={`/request-a-quote/?about=${encodeURIComponent(p.name)}`} className="btn btn-red w-full !min-h-11 !rounded-xl !px-3 text-[.9375rem]"><MessageCircle size={17} aria-hidden />{p.priceFils === null ? "Get a Quote" : "Request Availability"}</Link>}
                  <Link rel="nofollow" href={`/request-a-quote/?about=${encodeURIComponent(p.name)}`} className="btn btn-tint w-full !min-h-11 !rounded-xl !px-3 text-[.9375rem]">Get a Quote</Link>
                </div></td>)}
              </tr>
            </tbody>
          </table>
        </div>}
      {items.length >= 2 && <p className="mt-3 text-sm text-mut">Want a different one instead? Remove a product above, then pick another from its category. This page link can be shared as-is.</p>}
    </main></>;
}
