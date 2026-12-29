"use client";
import { CheckCircle2, Eye, ImagePlus, Monitor, ShoppingCart, Smartphone, Square, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { imageUrl } from "@/core/media-url";
import { aed, toFils } from "@/core/money";
import { breakdown, pct } from "@/core/pricing";
import { stockLabel } from "@/core/stock";

type Cat = { id: number; name: string; path: string };
type Img = { key: string; alt: string };
type Snap = {
  name: string; brand: string; sku: string; price: number | null; was: number | null;
  vatBps: number; vatIn: boolean; stock: string; live: boolean;
  images: Img[]; cats: Cat[]; summary: string; description: string;
};
type P = { cats: Cat[]; slug: string | null; defaultVatBps: number; defaultVatIn: boolean; defaultShowQty: boolean; defaultLowAt: number };

const strip = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
/** Admin's own unsaved HTML, shown back to them only. Scripts/handlers are removed;
    the server cleans it properly on save (cleanHtml). */
function safeHtml(h: string) {
  if (typeof document === "undefined") return "";
  const d = new DOMParser().parseFromString(h, "text/html");
  d.querySelectorAll("script,iframe,object,embed,form,link,meta,style").forEach((n) => n.remove());
  d.querySelectorAll("*").forEach((n) => { for (const a of [...n.attributes]) if (/^on/i.test(a.name) || ((a.name === "href" || a.name === "src") && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name); });
  return d.body.innerHTML;
}
function specsOf(h: string): [string, string][] {
  const out: [string, string][] = [];
  for (const line of strip(h.replace(/<\/(p|li|tr|div|h[1-6])>/gi, "\n")).split(/\n| {2,}/)) {
    const m = line.match(/^([^:]{2,40}):\s*(.{1,120})$/);
    if (m && !/https?/i.test(m[1]!)) out.push([m[1]!.trim(), m[2]!.trim()]);
    if (out.length >= 12) break;
  }
  return out;
}

/** Live customer preview of the product form: reads the form itself (unsaved values,
    uploaded photos, category ticks), so it updates while staff type. Cost/profit are
    never read, so they can never appear here. */
export function ProductPreview(p: P) {
  const [open, setOpen] = useState(false), [tab, setTab] = useState<"page" | "phone" | "card">("page"), [s, setS] = useState<Snap | null>(null), [main, setMain] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);

  const read = () => {
    const form = btn.current?.closest("form"); if (!form) return;
    const v = (n: string) => (form.querySelector<HTMLInputElement>(`[name="${n}"]`)?.value ?? "").trim();
    const on = (n: string) => !!form.querySelector<HTMLInputElement>(`[name="${n}"]:checked`);
    let images: Img[] = []; try { images = JSON.parse(v("images") || "[]"); } catch { images = []; }
    const catIds = [...form.querySelectorAll<HTMLInputElement>('[name="cat"]')].map((i) => Number(i.value));
    const track = on("trackStock"), qty = Math.max(0, Math.floor(Number(v("stockQty")) || 0));
    const showSel = v("showStockQty");
    setS({
      name: v("name"), brand: v("brand"), sku: v("sku"),
      price: v("price") ? toFils(v("price")) : null, was: v("was") ? toFils(v("was")) : null,
      vatBps: v("vatRate") ? Math.round((Number(v("vatRate")) || 0) * 100) : p.defaultVatBps,
      vatIn: v("vatIn") === "default" || !v("vatIn") ? p.defaultVatIn : v("vatIn") === "yes",
      stock: stockLabel(
        { inStock: track ? qty > 0 : on("inStock"), trackStock: track, stockQty: track ? qty : null, lowStockAt: v("lowStockAt") ? Number(v("lowStockAt")) : null, showStockQty: showSel === "default" || !showSel ? null : showSel === "yes" },
        { showStockQty: p.defaultShowQty, lowStockAt: p.defaultLowAt }),
      live: on("live"), images,
      cats: p.cats.filter((c) => catIds.includes(c.id)),
      summary: v("summary"), description: v("description"),
    });
  };
  useEffect(() => { if (!open) return; read(); const t = setInterval(read, 400); return () => clearInterval(t); }); // eslint-disable-line react-hooks/exhaustive-deps

  const split = s?.price ? breakdown(s.price, { vatBps: s.vatBps, pricesIncludeVat: s.vatIn }) : null;
  const incl = split ? `${aed(split.grossFils)} incl. VAT (${pct(s!.vatBps)}%)` : "";
  const out = s?.stock === "Available on Request";
  const warnings = s ? [
    !s.name && "No product name yet",
    !s.images.length && "No photo — customers see a blank box",
    s.images.some((i) => !i.alt.trim()) && "A photo has no “What it shows” text (Google/screen readers)",
    !s.price && "No price — shows “Ask for price”",
    !s.cats.length && "No category ticked — hard for customers to find",
    !s.live && "“Show on the website” is unticked — saved hidden, customers cannot see it",
    !strip(s.description) && "No full description yet",
  ].filter(Boolean) as string[] : [];
  const img = s?.images[Math.min(main, Math.max(0, s.images.length - 1))];
  const crumb = s?.cats.length ? [...s.cats].sort((a, b) => b.path.split("/").length - a.path.split("/").length)[0]! : null;

  const buyBox = s && <div className="grid gap-3 rounded-2xl border border-line p-4">
    {s.price && split ? <div><p className="text-2xl font-bold tabular-nums">{aed(s.price)} <span className="text-sm font-medium text-mut">{s.vatBps <= 0 ? "No VAT" : s.vatIn ? `VAT ${pct(s.vatBps)}% included` : `+ VAT ${pct(s.vatBps)}%`}</span></p>
      <p className="text-sm text-mut tabular-nums">{incl} · {aed(split.netFils)} before VAT</p>
      {s.was && s.was > s.price && <p className="text-sm text-mut">Was <s className="tabular-nums">{aed(s.was)}</s></p>}</div>
      : <p className="text-2xl font-bold">Ask for price</p>}
    <p className={`flex items-center gap-1.5 font-medium ${out ? "text-warn" : "text-green"}`}><CheckCircle2 size={18} aria-hidden />{s.stock}</p>
    <button type="button" disabled className="btn btn-red w-full opacity-80"><ShoppingCart size={18} aria-hidden />{out ? "Request Availability" : s.price ? "Add to Cart" : "Get a Quote"}</button>
    <button type="button" disabled className="btn btn-soft w-full opacity-80">Get a Quote</button>
    <p className="text-center text-xs text-mut">Preview only — buttons do nothing here</p>
  </div>;

  const page = s && <div className={tab === "phone" ? "mx-auto w-[375px] max-w-full" : ""}>
    <p className="text-sm text-mut">Home{crumb && <> / {crumb.path.split("/").join(" / ")}</>} / <span className="text-ink">{s.name || "Product name"}</span></p>
    <div className={`mt-3 grid gap-5 ${tab === "phone" ? "" : "md:grid-cols-2"}`}>
      <div>
        <div className="grid aspect-[4/3] place-items-center rounded-2xl bg-soft p-4">
          {img ? <img src={imageUrl(img.key, 640)} alt={img.alt || s.name} className="max-h-full object-contain mix-blend-multiply" /> : <span className="grid place-items-center gap-2 text-mut"><ImagePlus size={36} aria-hidden />No photo yet</span>}
        </div>
        {s.images.length > 1 && <div className="mt-2 flex flex-wrap gap-2">{s.images.map((i, n) => <button key={i.key} type="button" aria-label={`Photo ${n + 1}${n === 0 ? " (main)" : ""}`} aria-pressed={n === main} onClick={() => setMain(n)} className={`size-16 rounded-xl bg-soft p-1 ring-2 ${n === main ? "ring-red" : "ring-transparent"}`}><img src={imageUrl(i.key, 320)} alt="" className="size-full object-contain mix-blend-multiply" /></button>)}</div>}
        {img && <p className="mt-2 text-xs text-mut">Photo text: “{img.alt || "— empty —"}”{main === 0 && s.images.length > 1 ? " · main photo" : ""}</p>}
      </div>
      <div className="grid content-start gap-3">
        {s.brand && <p className="text-xs font-semibold tracking-wide text-mut uppercase">{s.brand}</p>}
        <h3 className="text-2xl font-bold tracking-tight">{s.name || "Product name"}</h3>
        <div className="flex flex-wrap gap-1.5 text-sm">
          {crumb && <span className="rounded-full bg-soft px-2.5 py-1">{crumb.name}</span>}
          <span className="rounded-full bg-soft px-2.5 py-1">{s.stock}</span>
          {s.brand && <span className="rounded-full bg-soft px-2.5 py-1">Brand: {s.brand}</span>}
          {s.sku && <span className="rounded-full bg-soft px-2.5 py-1">Part number: {s.sku}</span>}
        </div>
        {strip(s.summary) && <div className="text-[.9375rem] leading-relaxed" dangerouslySetInnerHTML={{ __html: safeHtml(s.summary) }} />}
        {buyBox}
      </div>
    </div>
    {(strip(s.description) || specsOf(s.description).length > 0) && <div className="mt-6 border-t border-line pt-4">
      <h4 className="font-semibold">About this product</h4>
      {specsOf(s.description).length > 0 && <table className="mt-2 w-full text-sm"><tbody>{specsOf(s.description).map(([k, val]) => <tr key={k} className="border-b border-line"><th className="py-1.5 pr-3 text-left font-medium text-mut">{k}</th><td className="py-1.5">{val}</td></tr>)}</tbody></table>}
      <div className="mt-2 max-w-[68ch] text-[.9375rem] leading-relaxed" dangerouslySetInnerHTML={{ __html: safeHtml(s.description) }} />
    </div>}
  </div>;

  const card = s && <div className="grid gap-5 sm:grid-cols-[260px_1fr]">
    <div className="rounded-2xl border border-line bg-white p-3 shadow-sm">
      <div className="grid aspect-square place-items-center rounded-xl bg-soft p-3">{s.images[0] ? <img src={imageUrl(s.images[0].key, 320)} alt={s.images[0].alt || s.name} className="max-h-full object-contain mix-blend-multiply" /> : <ImagePlus className="text-mut" aria-hidden />}</div>
      {s.brand && <p className="mt-2.5 text-xs font-semibold tracking-wide text-mut uppercase">{s.brand}</p>}
      <p className="line-clamp-2 min-h-[2.6em] font-medium">{s.name || "Product name"}</p>
      {s.sku && <p className="text-sm text-mut">Model: {s.sku}</p>}
      {s.price ? <><p className="mt-1 text-lg font-bold tabular-nums">{aed(s.price)}</p><p className="text-sm text-mut tabular-nums">{incl}</p></> : <p className="mt-1 text-lg font-bold">Ask for price</p>}
      <p className={`mt-1 flex items-center gap-1.5 text-sm font-medium ${out ? "text-warn" : "text-green"}`}><CheckCircle2 size={16} aria-hidden />{s.stock}</p>
      <button type="button" disabled className="btn btn-red mt-2.5 w-full opacity-80"><ShoppingCart size={17} aria-hidden />{out ? "Request Availability" : s.price ? "Add to Cart" : "Get a Quote"}</button>
    </div>
    <div>
      <h4 className="font-semibold">Compare row</h4>
      <table className="mt-2 w-full text-sm"><tbody>
        {[["Brand", s.brand || "—"], ["Model / SKU", s.sku || "—"], ["Category", crumb?.name ?? "—"], ["Price", s.price ? `${aed(s.price)} · ${incl}` : "Ask for price"], ["Availability", s.stock]].map(([k, val]) =>
          <tr key={k} className="border-b border-line"><th className="py-1.5 pr-3 text-left font-medium text-mut">{k}</th><td className="py-1.5">{val}</td></tr>)}
      </tbody></table>
      <p className="mt-3 text-sm text-mut">This is how it looks in category grids, search shelves and the compare table.</p>
    </div>
  </div>;

  return <>
    <button ref={btn} type="button" onClick={() => { setOpen((o) => !o); setMain(0); }} aria-expanded={open} className="btn btn-soft pointer-events-auto max-lg:shadow-[0_12px_30px_-10px_rgb(15_16_19/.5)]"><Eye size={18} aria-hidden />Preview</button>
    {open && s && <aside aria-label="Customer preview" className="fixed inset-y-0 right-0 z-50 flex w-[min(46rem,100vw)] flex-col bg-white shadow-[-18px_0_50px_-18px_rgb(15_16_19/.45)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-3.5">
        <p className="mr-1 font-semibold">Customer preview</p>
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-medium ${s.live ? "bg-soft text-green" : "bg-warnt text-warn"}`}>{s.live ? "Will show on website" : "Hidden — not on website"}</span>
        <span className="text-sm text-mut">updates as you type</span>
        <div className="ml-auto flex gap-1" role="tablist" aria-label="Preview type">
          {([["page", Monitor, "Product page"], ["phone", Smartphone, "Phone"], ["card", Square, "Card"]] as const).map(([t, I, l]) =>
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`btn !min-h-10 !px-3 ${tab === t ? "btn-red" : "btn-soft"}`}><I size={16} aria-hidden />{l}</button>)}
          <button type="button" aria-label="Close preview" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-full bg-soft hover:bg-[#e7e9ed]"><X size={18} aria-hidden /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">
        {warnings.length > 0 && <div className="mb-4 rounded-2xl bg-warnt p-3.5 text-warn"><p className="flex items-center gap-1.5 font-semibold"><TriangleAlert size={17} aria-hidden />Check before saving</p><ul className="mt-1 list-disc pl-5 text-sm">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}
        {tab === "card" ? card : page}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line p-3.5">
        <p className="text-sm text-mut">Cost and profit are never shown to customers.</p>
        {p.slug && s.live && <a href={`/product/${p.slug}/`} target="_blank" rel="noopener" className="btn btn-soft ml-auto"><Eye size={17} aria-hidden />View product on site</a>}
        <button type="button" onClick={() => setOpen(false)} className={`btn btn-red ${p.slug && s.live ? "" : "ml-auto"}`}>Back to editing</button>
      </div>
    </aside>}
  </>;
}
