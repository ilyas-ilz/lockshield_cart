"use client";
import { useState } from "react";
import { aed, toFils } from "@/core/money";
import { breakdown, pct, sellingFromCost, vatNote } from "@/core/pricing";
import { Field } from "../store/field";
import { SelectField } from "../ui/select";
type P = {
  priceFils: number | null; costFils: number | null; marginBps: number | null; priceOverride: boolean;
  vatBpsOverride: number | null; pricesIncludeVatOverride: boolean | null;
  defaultVatBps: number; defaultPricesIncludeVat: boolean; defaultMarginBps: number;
};
const txt = (fils: number | null) => (fils === null ? "" : (fils / 100).toFixed(2));
/**
 * Cost, profit-on-cost and VAT for one product. Staff-only screen (admin + catalogue).
 * With a cost and no manual override the selling price is worked out here for preview and
 * again on the server when saving; the manual price box is then disabled. Ticking the
 * override makes the typed price win and flags the product as manually priced.
 * Without a cost nothing changes: the typed price is the price, as before.
 */
export function PriceFields(p: P) {
  const [cost, setCost] = useState(txt(p.costFils)), [margin, setMargin] = useState(String((p.marginBps ?? p.defaultMarginBps) / 100)), [over, setOver] = useState(p.priceOverride && p.costFils !== null), [price, setPrice] = useState(txt(p.priceFils)), [vatRate, setVatRate] = useState(p.vatBpsOverride === null ? "" : String(p.vatBpsOverride / 100)), [vatIn, setVatIn] = useState(p.pricesIncludeVatOverride === null ? "default" : p.pricesIncludeVatOverride ? "yes" : "no");
  const costFils = cost.trim() === "" ? null : toFils(cost), marginBps = Math.round((Number(margin) || 0) * 100), auto = costFils !== null && !over ? sellingFromCost(costFils, marginBps) : null, selling = auto !== null ? auto || null : price.trim() === "" ? null : toFils(price); /* a zero selling price saves as Ask for price; tick the manual price to set one */
  const vat = { vatBps: vatRate.trim() === "" ? p.defaultVatBps : Math.round((Number(vatRate) || 0) * 100), pricesIncludeVat: vatIn === "default" ? p.defaultPricesIncludeVat : vatIn === "yes" };
  const split = selling === null ? null : breakdown(selling, vat);
  return <div className="grid gap-4 rounded-2xl bg-soft p-4">
    <div className="grid gap-4 sm:grid-cols-3">
      <Field name="cost" label="Cost (AED)" inputMode="decimal" optional value={cost} onChange={(e) => setCost(e.target.value)} hint="What it costs us. Customers never see this." />
      <Field name="margin" label="Profit on cost (%)" type="number" step="0.01" min={0} max={1000} value={margin} onChange={(e) => setMargin(e.target.value)} hint={`Shop default is ${pct(p.defaultMarginBps)}%`} />
      <Field name="price" label={over ? "Selling price, set by hand (AED)" : "Selling price (AED)"} inputMode="decimal" value={auto !== null ? txt(auto) : price} disabled={auto !== null} onChange={(e) => setPrice(e.target.value)} hint={auto !== null ? "Worked out from cost + profit" : "Empty shows \u201cAsk for price\u201d"} />
    </div>
    {costFils !== null && <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="priceOverride" checked={over} onChange={(e) => { setOver(e.target.checked); if (e.target.checked && auto !== null) setPrice(txt(auto)); }} className="check" />Set the selling price by hand instead{over && <span className="rounded-full bg-warnt px-2.5 py-0.5 text-sm font-semibold text-warn">Manual price</span>}</label>}
    <p aria-live="polite" className="rounded-xl bg-white px-4 py-3 text-[.9375rem]">
      {costFils === null ? <>No cost entered, so the selling price stays as typed{selling !== null && split ? <>: <strong>{aed(selling)}</strong> {vatNote(vat)} ({aed(split.grossFils)} with VAT, {aed(split.netFils)} before VAT)</> : ""}.</>
        : selling === null || !split ? <>Cost <strong>{aed(costFils)}</strong> with no selling price yet.</>
        : <>Cost <strong>{aed(costFils)}</strong> → Selling <strong>{aed(selling)}</strong> {vatNote(vat)} ({aed(split.grossFils)} with VAT, {aed(split.netFils)} before VAT) → Profit <strong>{aed(selling - costFils)}</strong> ({pct(marginBps)}% on cost{over ? ", price set by hand" : ""})</>}
    </p>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field name="vatRate" label="VAT for this product (%)" type="number" step="0.01" min={0} max={100} optional value={vatRate} onChange={(e) => setVatRate(e.target.value)} hint={`Empty uses the shop default, ${pct(p.defaultVatBps)}%`} />
      <SelectField label="VAT in this product's price" name="vatIn" value={vatIn} onChange={setVatIn} options={[{ v: "default", l: `Use shop default (${p.defaultPricesIncludeVat ? "VAT already inside" : "VAT added on top"})` }, { v: "no", l: "VAT is added on top" }, { v: "yes", l: "VAT is already inside" }]} />
    </div>
    <p className="text-sm text-mut">On the website this product shows: {selling === null ? "Ask for price" : `${aed(selling)} ${vatNote(vat)}`}{split ? `, ${aed(split.grossFils)} with VAT` : ""}.</p>
  </div>;
}
