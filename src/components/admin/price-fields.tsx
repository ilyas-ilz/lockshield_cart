"use client";
import { useState } from "react";
import { aed, toFils } from "@/core/money";
import { breakdown, pct, sellingFromCost, vatNote } from "@/core/pricing";
import { Field } from "../store/field";
import { Fold, Pad, Panel } from "./ui";
import { SelectField } from "../ui/select";
type P = {
  priceFils: number | null; wasFils: number | null; costFils: number | null; marginBps: number | null; priceOverride: boolean;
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
  return <>
    <Panel title="Price"><Pad className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2">
        <Field name="price" label="Selling price (AED)" inputMode="decimal" value={auto !== null ? txt(auto) : price} disabled={auto !== null} onChange={(e) => setPrice(e.target.value)} hint={auto !== null ? "Worked out from the cost below" : over ? "Set by hand, not from the cost" : "Empty: the shop shows “Ask for price”"} />
        <Field name="was" label="Old price (AED)" inputMode="decimal" optional defaultValue={txt(p.wasFils || null)} hint="Shown crossed out. Only if it was really sold at this price." /></div>
      <p aria-live="polite" className="rounded-lg bg-soft px-3.5 py-2.5">{selling === null || !split ? "Customers see “Ask for price”." : <>Customers see <strong className="font-semibold">{aed(selling)}</strong> {vatNote(vat)}. With VAT they pay <strong className="font-semibold">{aed(split.grossFils)}</strong>.{costFils !== null && <> You earn {aed(selling - costFils)} on each.</>}</>}</p></Pad></Panel>
    <Fold title="Work out the price from the cost" now={costFils === null ? "Not used" : `Cost ${aed(costFils)}, profit ${pct(marginBps)}%`}><Pad className="!pt-3 grid gap-4"><div className="grid gap-4 sm:grid-cols-2">
        <Field name="cost" label="What it costs you (AED)" inputMode="decimal" optional value={cost} onChange={(e) => setCost(e.target.value)} hint="Customers never see this." />
        <Field name="margin" label="Your profit on the cost (%)" type="number" step="0.01" min={0} max={1000} value={margin} onChange={(e) => setMargin(e.target.value)} hint={`Usually ${pct(p.defaultMarginBps)}%`} /></div>
      {costFils !== null && <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="priceOverride" checked={over} onChange={(e) => { setOver(e.target.checked); if (e.target.checked && auto !== null) setPrice(txt(auto)); }} className="check" />Let me type the selling price myself</label>}</Pad></Fold>
    <Fold title="VAT for this product" now={vatRate.trim() === "" && vatIn === "default" ? `As for the whole shop: ${pct(p.defaultVatBps)}%, ${p.defaultPricesIncludeVat ? "already in the price" : "added to the price"}` : `${pct(vat.vatBps)}%, ${vat.pricesIncludeVat ? "already in the price" : "added to the price"}`}><Pad className="!pt-3 grid gap-4 sm:grid-cols-2">
      <Field name="vatRate" label="VAT (%)" type="number" step="0.01" min={0} max={100} optional value={vatRate} onChange={(e) => setVatRate(e.target.value)} hint={`Empty: as for the whole shop, ${pct(p.defaultVatBps)}%`} />
      <SelectField label="Is VAT in the price?" name="vatIn" value={vatIn} onChange={setVatIn} options={[{ v: "default", l: `As for the whole shop, ${p.defaultPricesIncludeVat ? "already in it" : "added to it"}` }, { v: "no", l: "No, VAT is added" }, { v: "yes", l: "Yes, already in it" }]} /></Pad></Fold>
  </>;
}
