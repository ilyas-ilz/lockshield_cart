import type { Metadata } from "next";
import { env } from "@/env";
import { imageUrl } from "@/core/media-url";
import { text } from "@/core/html";
import { effectiveVat } from "@/core/pricing";
import type { Faq, Product, Settings } from "./types";
export const abs = (path: string) => new URL(path, env.SITE_URL).href;
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
export function pageMeta(i: { title: string; description?: string; path: string; image?: string | null; index?: boolean; type?: "website" | "article" | "product" }): Metadata {
  const title = i.title, description = i.description ? cut(i.description, 160) : undefined, url = abs(i.path), images = i.image ? [abs(imageUrl(i.image, 1200))] : [abs("/logo.png")];
  /* Next rejects og:type "product" at runtime (Invalid OpenGraph type), so product pages use "website" here; the Product JSON-LD carries the product semantics for search engines. */
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, images, type: i.type === "article" ? "article" : "website", siteName: "Lock Shield Cart", locale: "en_AE" }, twitter: { card: i.image ? "summary_large_image" : "summary", title, description, images }, ...(i.index === false ? { robots: { index: false, follow: true } } : {}) };
}
export const JsonText = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");
export const breadcrumbLd = (l: { name: string; path: string }[]) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: l.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, item: abs(x.path) })) });
export const faqLd = (l: Faq[]) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: l.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
/** Price is left out when there is none, so Google never sees a made-up offer. */
export function productLd(p: Pick<Product, "name" | "slug" | "sku" | "brand" | "priceFils" | "inStock" | "summaryHtml" | "descriptionHtml" | "images"> & Partial<Pick<Product, "vatBpsOverride" | "pricesIncludeVatOverride">>, s: Pick<Settings, "pricesIncludeVat"> & Partial<Pick<Settings, "vatBps" | "companyName">>) {
  const url = abs(`/product/${p.slug}/`), price = p.priceFils === null ? null : (p.priceFils / 100).toFixed(2);
  return { "@context": "https://schema.org", "@type": "Product", name: p.name, url, ...(p.images.length && { image: p.images.map((i) => abs(imageUrl(i.key, 1200))) }), description: cut(text(p.summaryHtml || p.descriptionHtml) || p.name, 5000), ...(p.sku && { sku: p.sku }), ...(p.brand && { brand: { "@type": "Brand", name: p.brand } }),
    ...(price && { offers: { "@type": "Offer", url, price, priceCurrency: "AED", availability: `https://schema.org/${p.inStock ? "InStock" : "OutOfStock"}`, priceSpecification: { "@type": "UnitPriceSpecification", price, priceCurrency: "AED", valueAddedTaxIncluded: effectiveVat(p, { vatBps: s.vatBps ?? 500, pricesIncludeVat: s.pricesIncludeVat }).pricesIncludeVat } /* per-product VAT; cost data is never part of this schema */, seller: { "@type": "Store", "@id": abs("/#business"), name: s.companyName || "Lock Shield Cart", url: abs("/") } } }) };
}
/** Turns the plain hours text from Settings ("Mon to Fri 9 am to 8 pm, Sat 10 am to 5 pm") into schema opening hours. Anything it cannot read is left out, never guessed. */
const DAYS: Record<string, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" }, DAY_ORDER = Object.values(DAYS);
const clock = (h: string, m: string | undefined, ap: string) => `${String((Number(h) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${m ?? "00"}`;
export function openingHoursSpec(hours: string) {
  const out: { "@type": "OpeningHoursSpecification"; dayOfWeek: string[]; opens: string; closes: string }[] = [];
  for (const part of hours.split(/[,;]/)) {
    const m = part.trim().match(/^(mon|tue|wed|thu|fri|sat|sun)(?:\s*(?:to|-|–)\s*(mon|tue|wed|thu|fri|sat|sun))?\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s*(?:to|-|–)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
    if (!m) continue;
    const from = DAY_ORDER.indexOf(DAYS[m[1]!.toLowerCase()]!), to = m[2] ? DAY_ORDER.indexOf(DAYS[m[2].toLowerCase()]!) : from;
    if (to < from) continue;
    out.push({ "@type": "OpeningHoursSpecification", dayOfWeek: DAY_ORDER.slice(from, to + 1), opens: clock(m[3]!, m[4], m[5]!), closes: clock(m[6]!, m[7], m[8]!) });
  }
  return out;
}
export const businessLd = (s: Settings) => { const hours = openingHoursSpec(s.hours ?? ""); return { "@context": "https://schema.org", "@type": "Store", "@id": abs("/#business"), name: s.companyName, legalName: s.legalName || "LOCK SHIELD Firefighting and Safety Equipment Installation LLC", url: abs("/"), logo: abs("/logo.png"), image: abs("/logo.png"), telephone: s.whatsapp, email: s.email, sameAs: ["https://lockshield.ae", "https://www.instagram.com/lockshield_cart/", "https://www.linkedin.com/company/lock-shield-fire-safety"], geo: { "@type": "GeoCoordinates", latitude: 25.2765, longitude: 55.3459 }, ...(hours.length && { openingHoursSpecification: hours }), address: { "@type": "PostalAddress", streetAddress: s.address.replace(/, Dubai(, UAE)?$/, ""), addressLocality: "Dubai", addressRegion: "Dubai", addressCountry: "AE" }, areaServed: { "@type": "Country", name: "United Arab Emirates" }, contactPoint: [s.whatsapp, s.phone2, s.office].filter(Boolean).map((t) => ({ "@type": "ContactPoint", telephone: t, contactType: "sales", areaServed: "AE" })) }; };
export const articleLd = (a: { title: string; path: string; image: string | null; date: string; modified: string; description: string }) => ({ "@context": "https://schema.org", "@type": "Article", headline: cut(a.title, 110), description: a.description, mainEntityOfPage: abs(a.path), datePublished: a.date, dateModified: a.modified, ...(a.image && { image: abs(imageUrl(a.image, 1200)) }), author: { "@type": "Organization", name: "Lock Shield Cart", url: abs("/about-us/") }, publisher: { "@id": abs("/#business") } });
export const serviceLd = (s: { name: string; description: string; path: string }) => ({ "@context": "https://schema.org", "@type": "Service", name: s.name, description: s.description, url: abs(s.path), provider: { "@id": abs("/#business") }, areaServed: { "@type": "Country", name: "United Arab Emirates" } });
