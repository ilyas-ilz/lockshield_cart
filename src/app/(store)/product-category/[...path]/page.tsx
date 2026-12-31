import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ListPage } from "@/components/store/list-page";
import { parseAvailability, parseBrands } from "@/core/list-filters";
import { toFils } from "@/core/money";
import { parsePagePath } from "@/core/paging";
import { facetsCached, getCategory, getChildren, getTrail, listCached, realBrands } from "@/server/cached";
import { pageMeta } from "@/server/seo";
/* No stored copies here: the filters in the address are read on every visit, and a stored page that reads them answers with an error. The lists themselves are remembered (server/cached.ts). */
type SP = Record<string, string | string[] | undefined>;
type P = { params: Promise<{ path: string[] }>; searchParams: Promise<SP> };
const u = (p: string) => `/product-category/${p}/`;
const one = (s: SP, k: string) => { const v = s[k]; return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""; };
const SORTS = ["popular", "low", "high", "name"] as const;
/* Some imported category intros are stale generic copy, or were cut off mid-word
   in the source data ("...Office Buildin"). Never render those: fall back to a
   complete, category-specific line instead. Admin copy that ends in a full
   sentence is used exactly as written. */
function introFor(name: string, intro: string) {
  const text = intro.trim();
  const stale = /central brain|conveyor|factory automation|smart homes|office buildin|products with prices in AED\. Order here/i.test(text);
  const cutOff = text.length > 100 && !/[.!?…"”’)]$/.test(text);
  if (text && !stale && !cutOff) return text;
  const n = name.toLowerCase();
  if (/detector/.test(n)) return "Addressable and conventional smoke, heat and multi-sensor detectors for early fire warning in offices, warehouses and residential buildings across the UAE. Prices are shown in AED; message us on WhatsApp to confirm compatibility, availability and delivery.";
  if (/control panel|panel/.test(n)) return "Conventional and addressable fire alarm control panels, repeaters and expansion parts for dependable detection and alarm management. Prices are shown in AED; message us on WhatsApp to confirm compatibility, availability and delivery.";
  if (/sounder|beacon/.test(n)) return "Sounders, beacons and combined alarm devices that give occupants a clear warning when a fire is detected. Prices are shown in AED; message us on WhatsApp to confirm compatibility, availability and delivery.";
  if (/module|interface/.test(n)) return "Input, output and interface modules for connecting detectors, sounders and building systems to your fire alarm panel. Prices are shown in AED; message us on WhatsApp to confirm compatibility, availability and delivery.";
  if (/call point/.test(n)) return "Manual call points for raising the fire alarm quickly and clearly at exits and escape routes. Prices are shown in AED; message us on WhatsApp to confirm compatibility, availability and delivery.";
  if (/testing/.test(n)) return "Testing kits and tools for checking smoke and heat detectors during routine fire alarm maintenance. Prices are shown in AED; message us on WhatsApp to confirm availability and delivery.";
  if (/extinguisher/.test(n)) return "Fire extinguishers for offices, warehouses, vehicles and homes, with clear AED pricing. Message us on WhatsApp to confirm the right type, availability and delivery.";
  if (/emergency light|signage|exit/.test(n)) return "Emergency lights and safety signage that keep escape routes visible during a power failure or evacuation. Prices are shown in AED; message us on WhatsApp to confirm availability and delivery.";
  if (/batter/.test(n)) return "Sealed lead-acid and standby batteries for fire alarm panels, emergency lights and backup power. Prices are shown in AED; message us on WhatsApp to confirm size, availability and delivery.";
  if (/cable/.test(n)) return "Fire-resistant alarm cable for dependable detector, sounder and panel wiring. Prices are shown in AED; message us on WhatsApp to confirm availability and delivery.";
  return `Browse our range of ${n} with prices displayed in AED. Contact us on WhatsApp to confirm availability and delivery.`;
}
async function load(path: string[]) { const p = parsePagePath(path); if (!p) return null; if ("redirect" in p) return p; const c = await getCategory(p.base.join("/")); return c ? { c, page: p.page } : null; }
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await load((await params).path); if (!r || "redirect" in r) return {}; const { c, page } = r;
  const t = c.seo.title || `${c.name} in Dubai and the UAE | Lock Shield Cart`;
  return pageMeta({ title: page > 1 ? `${c.name}, page ${page} | Lock Shield Cart` : t, description: page > 1 ? `Page ${page} of ${c.name.toLowerCase()} at Lock Shield Cart.` : introFor(c.name, c.seo.description || c.intro) || `Shop ${c.count.toLocaleString("en-US")} ${c.name.toLowerCase()} products with prices in AED. Free delivery over AED 1,000 across the UAE. Order online, confirm on WhatsApp.`, path: u(c.path) + (page > 1 ? `page/${page}/` : ""), image: c.imageKey, index: c.count > 0 });
}
export default async function CategoryPage({ params, searchParams }: P) {
  const r = await load((await params).path); if (!r) notFound(); if ("redirect" in r) permanentRedirect(u(r.redirect));
  const { c } = r, s = await searchParams, qp = Number(one(s, "page")), page = Number.isInteger(qp) && qp > 0 && qp < 10000 ? qp : r.page;
  const brands = parseBrands([s.brand, s.brands]), availability = parseAvailability(one(s, "avail"), one(s, "stock"));
  const min = one(s, "min").slice(0, 12), max = one(s, "max").slice(0, 12);
  const sort = SORTS.find((x) => x === one(s, "sort")) ?? "popular";
  const filter = { categoryId: c._id, brandSlugs: await realBrands(brands), availability: availability || undefined,
    minFils: min ? toFils(min) ?? undefined : undefined, maxFils: max ? toFils(max) ?? undefined : undefined };
  const [data, facets, kids, trail] = await Promise.all([
    listCached({ ...filter, sort, page }), facetsCached(filter), getChildren(c._id), getTrail(c.path),
  ]);
  if (page > data.pages && data.total > 0) notFound();
  const query = new URLSearchParams();
  brands.forEach((b) => query.append("brand", b));
  if (min) query.set("min", min); if (max) query.set("max", max);
  if (availability) query.set("avail", availability); if (sort !== "popular") query.set("sort", sort);
  const intro = introFor(c.name, c.intro);
  const tagline = /testing/i.test(c.name) ? "Reliable Testing. Safer Tomorrow."
    : /extinguisher/i.test(c.name) ? "Ready when it matters."
    : /emergency light|signage/i.test(c.name) ? "Clear guidance. Safe exits."
    : "Genuine equipment. Confirmed on WhatsApp.";
  return <><ListPage trail={trail.map((t) => ({ name: t.name, path: u(t.path) }))} title={c.name} intro={intro}
    chips={kids.map((k) => ({ name: k.name, path: u(k.path), count: k.count }))} data={data} page={page} base={u(c.path)}
    filter={`category=${encodeURIComponent(c.path)}`} body={c.bodyHtml} faqs={c.faqs} facets={facets} tagline={tagline} heroImage={c.imageKey}
    query={query.size ? query.toString() : undefined}
    state={{ q: "", category: c.path, brand: brands[0] ?? "", brands, min, max, stock: availability === "in", availability, sort }} />
    {page === 1 && <section className="wrap sec"><div className="rounded-card bg-soft p-5 lg:p-6"><h2 className="h-title">Need installation, AMC or DCD approval?</h2><p className="mt-1.5 max-w-[70ch] leading-snug">This shop supplies the equipment. Our services team at <a href="https://lockshield.ae" className="font-medium text-red underline">lockshield.ae</a> installs it, maintains it under an annual maintenance contract and handles DCD approvals across the UAE.</p></div></section>}</>;
}
