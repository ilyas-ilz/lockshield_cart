"use client";
import { useState } from "react";
import { stockLabel } from "@/core/stock";
import { Field } from "../store/field";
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
  return <div className="grid gap-3 rounded-2xl bg-soft p-4">
    <label className="flex min-h-11 items-center gap-2.5 font-medium">
      <input type="checkbox" name="trackStock" checked={track} onChange={(e) => setTrack(e.target.checked)} className="check" />
      Track stock quantity
      <span className="text-sm font-normal text-mut">orders reduce it automatically</span>
    </label>
    {track ? <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="stockQty" label="Quantity on hand" type="number" min={0} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} hint="How many we really have" />
        <Field name="lowStockAt" label="Low stock alert at" type="number" min={0} step={1} inputMode="numeric" optional value={low} onChange={(e) => setLow(e.target.value)} hint={`Empty uses the shop default, ${p.defaultLowAt}`} />
      </div>
      <SelectField label="Show quantity to customers" name="showStockQty" value={show} onChange={setShow} options={[
        { v: "default", l: `Use shop default (${p.defaultShowQty ? "show the number" : "hide the number"})` },
        { v: "yes", l: "Yes, show “Only X available” when low" },
        { v: "no", l: "No, just say “Low stock”" },
      ]} />
    </> : <label className="flex min-h-11 items-center gap-2.5">
      <input type="checkbox" name="inStock" checked={legacy} onChange={(e) => setLegacy(e.target.checked)} className="check" />In stock
    </label>}
    <p aria-live="polite" className="rounded-xl bg-white px-4 py-3 text-[.9375rem]">Customers see: <strong className={preview === "Available on Request" ? "text-warn" : "text-green"}>{preview}</strong>{track && n > 0 && n <= lowN ? " — and it appears on the refill sheet." : track && n === 0 ? " — it cannot be ordered until refilled." : ""}</p>
  </div>;
}
