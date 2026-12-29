"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { confirmStockCsv, previewStockCsv, saveStockSheet, type StockImportRow } from "@/server/actions/content";
export type SheetRow = { id: number; name: string; sku: string | null; brand: string | null; qty: number | null; lowAt: number; state: "ok" | "low" | "out" | "untracked" };
const badge = (s: SheetRow["state"]) => s === "out" ? <span className="rounded-full bg-redt px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-deep">Out — refill</span>
  : s === "low" ? <span className="rounded-full bg-warnt px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warn">Low — refill soon</span>
  : s === "ok" ? <span className="rounded-full bg-soft px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-green">OK</span>
  : <span className="text-xs whitespace-nowrap text-mut">Not tracked</span>;
/** Editable refill sheet: type new quantities, save once with a reason.
    CSV import previews first (id/part number + qty), nothing saves until confirmed. */
export function StockSheet({ rows }: { rows: SheetRow[] }) {
  const [vals, setVals] = useState<Record<number, string>>({}), [reason, setReason] = useState("Refill received"),
    [msg, setMsg] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false),
    [imp, setImp] = useState<{ rows: StockImportRow[]; errors: string[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const changed = rows.flatMap((r) => { const v = vals[r.id]; if (v === undefined || v.trim() === "") return []; const n = Number(v); return Number.isInteger(n) && n >= 0 && n !== r.qty ? [{ id: r.id, qty: n }] : []; });
  async function save() {
    setBusy(true); setErr(""); setMsg("");
    const r = await saveStockSheet(changed, reason);
    setBusy(false);
    if ("error" in r) setErr(r.error); else { setMsg(r.msg + ". Reload to see fresh quantities."); setVals({}); }
  }
  async function pick(f: File | undefined) {
    if (!f) return; setErr(""); setMsg("");
    const r = await previewStockCsv(await f.text());
    if ("error" in r) setErr(r.error); else setImp(r);
  }
  async function applyImport() {
    if (!imp) return; setBusy(true);
    const r = await confirmStockCsv(imp.rows);
    setBusy(false);
    if ("error" in r) setErr(r.error); else { setMsg(r.msg + ". Reload to see fresh quantities."); setImp(null); }
  }
  return <div className="grid gap-3">
    <div className="flex flex-wrap items-end gap-2.5 rounded-card bg-soft p-4">
      <label className="grid min-w-56 flex-1 gap-1.5"><span className="text-[.9375rem] font-medium">Reason for this change</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="Refill received, stock count, damaged…" /></label>
      <button type="button" disabled={busy || !changed.length} onClick={save} className="btn btn-red min-h-12 disabled:opacity-50">{busy ? "Saving…" : `Save ${changed.length || ""} ${changed.length === 1 ? "quantity" : "quantities"}`}</button>
      <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Import stock CSV" onChange={(e) => pick(e.target.files?.[0])} />
      <button type="button" onClick={() => file.current?.click()} className="btn btn-soft min-h-12">Import CSV…</button>
      <a href="/admin/export/?kind=refill" className="btn btn-soft min-h-12">Export refill CSV</a>
    </div>
    {msg && <p role="status" className="rounded-2xl bg-soft px-4 py-3 font-medium text-green">{msg}</p>}
    {err && <p role="alert" className="rounded-2xl bg-redt px-4 py-3 font-medium text-deep">{err}</p>}
    {imp && <div className="grid gap-2 rounded-card border border-line p-4">
      <p className="font-medium">CSV preview — {imp.rows.length} products will change. Nothing is saved yet.</p>
      {imp.errors.length > 0 && <ul className="text-sm text-bad">{imp.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="max-h-64 overflow-y-auto"><table className="w-full text-left text-[.9375rem]"><thead><tr className="text-mut"><th className="py-1 pr-3 font-medium">Product</th><th className="py-1 pr-3 font-medium">Part number</th><th className="py-1 pr-3 font-medium">Now</th><th className="py-1 font-medium">New qty</th></tr></thead>
        <tbody>{imp.rows.slice(0, 100).map((r) => <tr key={r.line} className="border-t border-line"><td className="py-1.5 pr-3">{r.name}</td><td className="py-1.5 pr-3">{r.sku}</td><td className="py-1.5 pr-3 tabular-nums">{r.from ?? "—"}</td><td className="py-1.5 font-semibold tabular-nums">{r.to}</td></tr>)}</tbody></table></div>
      <div className="flex gap-2"><button type="button" disabled={busy || !imp.rows.length} onClick={applyImport} className="btn btn-red min-h-11 disabled:opacity-50">Apply import</button>
      <button type="button" onClick={() => setImp(null)} className="btn btn-soft min-h-11">Cancel</button></div>
    </div>}
    <div className="overflow-x-auto rounded-card border border-line">
      <table className="w-full min-w-[42rem] text-left text-[.9375rem]">
        <thead><tr className="bg-soft text-mut"><th className="px-3.5 py-2.5 font-medium">Product</th><th className="px-3 py-2.5 font-medium">Part number</th><th className="px-3 py-2.5 font-medium">Brand</th><th className="px-3 py-2.5 font-medium">State</th><th className="px-3 py-2.5 font-medium">Alert at</th><th className="px-3.5 py-2.5 font-medium">Quantity on hand</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line">
          <td className="px-3.5 py-2"><Link href={`/admin/products/${r.id}/`} className="font-medium hover:underline">{r.name}</Link></td>
          <td className="max-w-44 truncate px-3 py-2 whitespace-nowrap tabular-nums" title={r.sku?.trim() || "No part number"}>{r.sku?.trim() || <span className="text-mut">—</span>}</td><td className="max-w-40 truncate px-3 py-2 whitespace-nowrap" title={r.brand?.trim() || "No brand"}>{r.brand?.trim() || <span className="text-mut">—</span>}</td>
          <td className="px-3 py-2 whitespace-nowrap">{badge(r.state)}</td><td className="px-3 py-2 whitespace-nowrap tabular-nums">{r.lowAt}</td>
          <td className="px-3.5 py-1.5"><input aria-label={`Quantity on hand for ${r.name}`} type="number" min={0} step={1} inputMode="numeric"
            value={vals[r.id] ?? (r.qty === null ? "" : String(r.qty))} placeholder="—"
            onChange={(e) => setVals((v) => ({ ...v, [r.id]: e.target.value }))}
            className={`input !min-h-11 w-28 text-center tabular-nums ${vals[r.id] !== undefined && Number(vals[r.id]) !== r.qty ? "!border-red font-semibold" : ""}`} /></td>
        </tr>)}</tbody>
      </table>
      {rows.length === 0 && <p className="px-4 py-6 text-mut">No products match. Track stock on a product first, or clear the search/filter.</p>}
    </div>
  </div>;
}
