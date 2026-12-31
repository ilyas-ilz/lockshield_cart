"use client";
import { useState } from "react";
import { stockLabel } from "@/core/stock";
import { Field } from "../store/field";
import { Pad, Panel } from "./ui";
import { SelectField } from "../ui/select";
type P = { trackStock: boolean; stockQty: number | null; lowStockAt: number | null; showStockQty: boolean | null; inStock: boolean; defaultShowQty: boolean; defaultLowAt: number };
/** Stock card on the product form. Tracked: quantity is the truth and orders decrement it.
    Untracked: the old In stock checkbox, exactly as before. */
export function StockFields(p: P) {
  const [track, setTrack] = useState(p.trackStock), [qty, setQty] = useState(p.stockQty === null ? "" : String(p.stockQty)),
    [low, setLow] = useState(p.lowStockAt === null ? "" : String(p.lowStockAt)),
    [show, setShow] = useState(p.showStockQty === null ? "default" : p.showStockQty ? "yes" : "no"),
    [legacy, setLegacy] = useState(p.inStock);
  const n = Math.max(0, Math.floor(Number(qty) || 0)), lowN = low.trim() === "" ? p.defaultLowAt : Math.max(0, Math.floor(Number(low) || 0));
  const preview = stockLabel({ inStock: legacy, trackStock: track, stockQty: track ? n : null, lowStockAt: lowN, showStockQty: show === "default" ? null : show === "yes" }, { showStockQty: p.defaultShowQty, lowStockAt: p.defaultLowAt });
  return <Panel title="Stock"><Pad className="grid gap-4">
    <label className="flex min-h-11 items-center gap-2.5 font-medium"><input type="checkbox" name="trackStock" checked={track} onChange={(e) => setTrack(e.target.checked)} className="check" /><span>Count the stock<span className="block text-sm leading-snug font-normal text-mut">Orders count it down by themselves</span></span></label>
    {p.stockQty !== null && <input type="hidden" name="stockWas" value={p.stockQty} />}
    {track ? <div className="grid gap-4">
      <Field name="stockQty" label="Number in stock" type="number" min={0} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
      <Field name="lowStockAt" label="Warn me at" type="number" min={0} step={1} inputMode="numeric" optional value={low} onChange={(e) => setLow(e.target.value)} hint={`Empty: at ${p.defaultLowAt}, as for the whole shop`} />
      <SelectField label="Tell customers the number?" name="showStockQty" value={show} onChange={setShow} options={[{ v: "default", l: `As for the whole shop, ${p.defaultShowQty ? "yes" : "no"}` }, { v: "yes", l: "Yes, when it is low" }, { v: "no", l: "No, only “Low stock”" }]} />
    </div> : <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="inStock" checked={legacy} onChange={(e) => setLegacy(e.target.checked)} className="check" />In stock</label>}
    <p aria-live="polite" className="rounded-lg bg-soft px-3.5 py-2.5">Customers see <strong className="font-semibold">{preview}</strong>.{track && n > 0 && n <= lowN ? " It is on your list to refill." : track && n === 0 ? " Nobody can order it until you add stock." : ""}</p>
  </Pad></Panel>;
}
