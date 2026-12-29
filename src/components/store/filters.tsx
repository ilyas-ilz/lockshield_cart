"use client";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { availabilityParam, clampPrice, priceBounds, type Availability, type Facets } from "@/core/list-filters";
import { SelectField } from "../ui/select";
import { GoLink, useGo, useListing } from "./listing";
export type FilterState = { q: string; category: string; brand: string; brands?: string[]; min: string; max: string; stock: boolean; availability?: Availability; sort: string };
export type Cat = { path: string; name: string; n: number; sub?: boolean };
const num = (n: number) => n.toLocaleString("en-US");
/** Filter panel like the reference: one card, expandable Category / Brand / Price /
    Availability sections with real counts. Category rows are links (partial loading,
    hover/active preserved); brand/price/availability submit in place on the same route. */
export function Filters({ f, categories, brands, links, facets, basePath = "/shop/" }: {
  f: FilterState; categories: Cat[]; brands: { slug: string; name: string }[];
  links?: (Cat & { href: string; on: boolean })[]; facets?: Facets; basePath?: string;
}) {
  const go = useGo(), { pending, busy } = useListing(), [sent, setSent] = useState(false), [moreBrands, setMoreBrands] = useState(false);
  useEffect(() => { if (!busy) setSent(false); }, [busy]);
  const picked = f.brands?.length ? f.brands : f.brand ? [f.brand] : [];
  const avail: Availability = f.availability ?? (f.stock ? "in" : "");
  const bounds = priceBounds(facets?.price ?? null);
  const [lo, setLo] = useState(f.min), [hi, setHi] = useState(f.max);
  useEffect(() => { setLo(f.min); setHi(f.max); }, [f.min, f.max]);
  const active = !!(picked.length || f.min || f.max || avail);
  const clearQ = new URLSearchParams(Object.entries({ q: f.q, sort: f.sort === "popular" ? "" : f.sort }).filter(([, v]) => v));
  const clearHref = basePath + (clearQ.size ? "?" + clearQ : "");
  const field = "input !min-h-11 w-full min-w-0 !px-3 tabular-nums focus-visible:!outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-red)]";
  const brandRows = [...(facets?.brands.length ? facets.brands : brands.map((b) => ({ ...b, count: 0 })))
    .reduce((m, b) => { const prev = m.get(b.slug); m.set(b.slug, prev ? { ...prev, count: prev.count + b.count } : b); return m; }, new Map<string, { slug: string; name: string; count: number }>()).values()];
  const shownBrands = moreBrands ? brandRows : brandRows.slice(0, 6);
  const section = (title: string, body: React.ReactNode, open = true) => (
    <details open={open} className="group border-t border-line pt-3 first:border-t-0 first:pt-0">
      <summary className="flex min-h-11 items-center justify-between font-semibold lg:min-h-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red/50">{title}<ChevronDown size={17} aria-hidden className="text-mut transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" /></summary>
      <div className="pt-1.5">{body}</div></details>);
  const checkRow = (name: string, value: string, label: string, count: number | null, checked: boolean) => (
    <label key={`${name}:${value}`} className="flex min-h-11 items-center gap-2.5 rounded-lg px-1.5 py-[7px] lg:min-h-9 lg:items-start text-[.9375rem] leading-snug transition-colors duration-150 hover:bg-soft motion-reduce:transition-none">
      <input type="checkbox" name={name} value={value} defaultChecked={checked} className="check mt-px !size-5 shrink-0 focus-visible:!outline-none focus-visible:shadow-[0_0_0_3px_rgb(211_19_31/.25)]" />
      <span className="min-w-0 flex-1 leading-snug">{label}</span>
      {count !== null && <span className="shrink-0 pt-[2px] text-right text-[.8125rem] leading-snug text-mut tabular-nums">({num(count)})</span>}</label>);
  const slider = bounds && <div className="px-1 pt-1">
    <div className="price-range" style={{ "--lo": `${((clampPrice(Number(lo) || bounds.min, bounds.min, bounds.max) - bounds.min) / (bounds.max - bounds.min)) * 100}%`, "--hi": `${((clampPrice(Number(hi) || bounds.max, bounds.min, bounds.max) - bounds.min) / (bounds.max - bounds.min)) * 100}%` } as React.CSSProperties}>
      <span aria-hidden className="price-track" /><span aria-hidden className="price-fill" />
      <input type="range" aria-label="Lowest price in AED" min={bounds.min} max={bounds.max} value={clampPrice(Number(lo) || bounds.min, bounds.min, bounds.max)}
        onChange={(e) => setLo(String(Math.min(Number(e.target.value), Number(hi) || bounds.max)))} />
      <input type="range" aria-label="Highest price in AED" min={bounds.min} max={bounds.max} value={clampPrice(Number(hi) || bounds.max, bounds.min, bounds.max)}
        onChange={(e) => setHi(String(Math.max(Number(e.target.value), Number(lo) || bounds.min)))} />
    </div>
    <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-mut">From AED<input name="min" inputMode="decimal" value={lo} placeholder={num(bounds.min)} onChange={(e) => setLo(e.target.value.replace(/[^\d.]/g, ""))} className={field} /></label>
      <span aria-hidden className="pt-5 text-mut">–</span>
      <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-mut">To AED<input name="max" inputMode="decimal" value={hi} placeholder={num(bounds.max)} onChange={(e) => setHi(e.target.value.replace(/[^\d.]/g, ""))} className={field} /></label>
    </div></div>;
  return <form action={basePath} onSubmit={(e) => {
      e.preventDefault(); const fd = new FormData(e.currentTarget), q = new URLSearchParams();
      if (f.q) q.set("q", f.q);
      const cat = String(fd.get("category") ?? ""); if (basePath === "/shop/" && cat) q.set("category", cat);
      fd.getAll("brand").forEach((b) => b && q.append("brand", String(b)));
      const min = String(fd.get("min") ?? "").trim(), max = String(fd.get("max") ?? "").trim();
      if (min && !(bounds && Number(min) <= bounds.min)) q.set("min", min);
      if (max && !(bounds && Number(max) >= bounds.max)) q.set("max", max);
      const av = availabilityParam(fd.get("avail-in") === "1", fd.get("avail-request") === "1");
      if (av) q.set("avail", av);
      if (f.sort !== "popular") q.set("sort", f.sort);
      setSent(true); go(basePath + (q.size ? "?" + q : ""));
    }} className="rounded-2xl border border-line bg-white p-3.5 shadow-[0_1px_2px_rgb(15_16_19/.04)]">
    <div className="flex items-center justify-between gap-2 pb-3">
      <h2 className="flex items-center gap-2 font-semibold"><SlidersHorizontal size={17} aria-hidden className="text-red" />Filter Products</h2>
      {active && <button type="button" onClick={() => go(clearHref)} className="min-h-11 px-1 text-sm font-medium text-red lg:min-h-9 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red/50">Clear All</button>}
    </div>
    <div className="flex flex-col gap-3">
      {links ? section("Category", <nav aria-label="Categories"><ul className="space-y-0.5">{links.map((c) => { const on = c.on, going = pending === c.href && !on; return <li key={c.path || "all"}>
        <GoLink href={c.href} aria-current={on ? "true" : undefined} className={`group relative flex min-h-11 w-full items-center lg:min-h-9 lg:items-start gap-2.5 rounded-lg py-[7px] pr-1.5 text-[.9375rem] leading-snug transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red/50 motion-reduce:transition-none ${c.sub ? "pl-9" : "pl-1.5"} ${on ? "bg-redt font-semibold text-red hover:bg-redt hover:text-red" : going ? "bg-grey font-medium text-ink" : "text-ink hover:bg-soft hover:text-ink"}`}>
          <span aria-hidden className={`mt-px grid size-5 shrink-0 place-items-center rounded-md border-[1.5px] text-[11px] leading-none font-bold text-white ${on ? "border-red bg-red" : "border-field bg-white"}`}>{on ? "✓" : ""}</span>
          <span className={`min-w-0 flex-1 leading-snug transition-transform duration-150 motion-reduce:transition-none ${on || going ? "" : "group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0"}`}>{c.name}</span>
          {c.n > 0 && <span className="shrink-0 pt-[2px] text-right text-[.8125rem] leading-snug font-normal text-mut tabular-nums">({num(c.n)})</span>}</GoLink></li>; })}</ul></nav>)
      : section("Category", <SelectField label="Category" name="category" defaultValue={f.category} className={field} options={[{ v: "", l: "All categories" }, ...categories.map((c) => ({ v: c.path, l: c.name, note: num(c.n), sub: c.sub }))]} />)}
      {brandRows.length > 0 && section("Brand", <div>
        {shownBrands.map((b) => checkRow("brand", b.slug, b.name, facets ? b.count : null, picked.includes(b.slug)))}
        {brandRows.length > 6 && <button type="button" onClick={() => setMoreBrands(!moreBrands)} aria-expanded={moreBrands} className="min-h-11 px-1.5 text-sm font-medium text-red lg:min-h-9 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red/50">{moreBrands ? "Show fewer" : `+ ${brandRows.length - 6} more…`}</button>}
      </div>)}
      {section("Price Range (AED)", slider || <div className="grid grid-cols-2 gap-2.5">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-mut">From<input name="min" inputMode="decimal" defaultValue={f.min} placeholder="0" className={field} /></label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-mut">To<input name="max" inputMode="decimal" defaultValue={f.max} placeholder="Any" className={field} /></label></div>)}
      {facets && section("Availability", <div>
        {checkRow("avail-in", "1", "In Stock", facets.availability.inStock, avail === "in")}
        {checkRow("avail-request", "1", "Available on Request", facets.availability.request, avail === "request")}
      </div>)}
    </div>
    <div className="mt-3.5 flex flex-col gap-1 border-t border-line pt-3.5">
      <button disabled={sent && busy} className="btn btn-red w-full !min-h-11 !rounded-xl">Show products{sent && busy && <span aria-hidden className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-white/40 border-t-white" />}</button>
      {active && <button type="button" onClick={() => go(clearHref)} className="btn btn-tint w-full !min-h-11 !rounded-xl">Reset Filters</button>}
    </div>
  </form>;
}
/* SortPick/SORTS live in sort-pick.tsx (listing imports them; importing from here was a
   circle). Re-exported so existing imports from filters keep working. */
export { SORTS, SortPick } from "./sort-pick";
