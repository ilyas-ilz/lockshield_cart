"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { confirmStockCsv, previewStockCsv, saveStockSheet, type StockImportRow } from "@/server/actions/content";
import { Chip, Fold, Note, Pad, Panel, RowLink, Table } from "./ui";
export type SheetRow = { id: number; name: string; sku: string | null; brand: string | null; qty: number | null; lowAt: number; state: "ok" | "low" | "out" | "untracked" };
const STATE = { out: ["Out", "r"], low: ["Low", "a"], ok: ["Enough", "g"], untracked: ["Not counted", "n"] } as const;
/** Type new numbers and save them once with a reason. A CSV file (id or part number, and qty) is shown first and saved only after a second press. */
export function StockSheet({ rows, empty }: { rows: SheetRow[]; empty: string }) {
  const router = useRouter(), [vals, setVals] = useState<Record<number, string>>({}), [reason, setReason] = useState("New delivery"),
    [msg, setMsg] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false),
    [imp, setImp] = useState<{ rows: StockImportRow[]; errors: string[] } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const changed = rows.flatMap((r) => { const v = vals[r.id]; if (v === undefined || v.trim() === "") return []; const n = Number(v); return Number.isInteger(n) && n >= 0 && n !== r.qty ? [{ id: r.id, qty: n, was: r.qty }] : []; });
  /* The numbers on the screen come from the server again after every save. */
  const run = async (work: () => Promise<{ error: string } | { msg: string }>, done: () => void) => { setBusy(true); setErr(""); setMsg(""); try { const r = await work(); if ("error" in r) setErr(r.error); else { setMsg(r.msg); done(); router.refresh(); } } catch { setErr("Not saved. Check your connection and try again."); } setBusy(false); };
  async function pick(f: File | undefined) {
    if (!f) return; setErr(""); setMsg("");
    try { const r = await previewStockCsv(await f.text()); if ("error" in r) setErr(r.error); else setImp(r); } catch { setErr("The file could not be read. Try again."); }
  }
  return <>
    {msg && <div role="status"><Note k="g">{msg}</Note></div>}{err && <div role="alert"><Note k="r">{err}</Note></div>}
    <Panel><Table empty={empty} cols={[{ h: "Product" }, { h: "Part number", bare: true }, { h: "Brand", off: true }, { h: "State", bare: true }, { h: "Low from", r: true }, { h: "Number in stock", r: true, side: true }]} rows={rows.map((r) => { const v = vals[r.id], on = v !== undefined && Number(v) !== r.qty; return { key: String(r.id), cells: [
      <RowLink key="n" href={`/admin/products/${r.id}/`}>{r.name}</RowLink>, r.sku?.trim() ?? "", r.brand?.trim() ?? "", <Chip key="s" t={STATE[r.state][0]} k={STATE[r.state][1]} />, r.lowAt,
      <input key="q" aria-label={`Number in stock for ${r.name}`} type="number" min={0} step={1} inputMode="numeric" value={v ?? (r.qty === null ? "" : String(r.qty))} onChange={(e) => setVals((l) => ({ ...l, [r.id]: e.target.value }))} className={`input !min-h-11 w-24 text-center tabular-nums ${on ? "!border-[#0b63b8] !bg-bluet font-semibold" : ""}`} />] }; })} /></Panel>
    {changed.length > 0 && <div className="savebar"><p className="mr-auto font-semibold">{changed.length} {changed.length === 1 ? "number" : "numbers"} changed</p><label className="flex min-w-0 items-center gap-2.5 max-sm:w-full">Why?<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="New delivery, count, damaged" className="input min-w-0 sm:!w-64" /></label><button type="button" className="btn btn-soft" onClick={() => setVals({})}>Undo</button><button type="button" disabled={busy} onClick={() => run(() => saveStockSheet(changed, reason), () => setVals({}))} className="btn btn-red">{busy ? "Saving" : "Save"}</button></div>}
    <div className="mt-3"><Fold title="Change many with a file" now="For a long list from Excel" open={!!imp || undefined}><Pad className="!pt-3"><p className="max-w-[80ch]">Download “Excel list to refill”, change the qty column, save it as CSV and choose it here. You see every change before it is saved.</p>
      <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-label="Stock file" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /><button type="button" onClick={() => file.current?.click()} className="btn btn-soft mt-3">Choose the file</button>
      {imp && <div className="mt-4 border-t border-line pt-3"><p className="font-semibold">{imp.rows.length} {imp.rows.length === 1 ? "product changes" : "products change"}. Nothing is saved yet.</p>{imp.errors.length > 0 && <ul className="mt-1 text-bad">{imp.errors.slice(0, 10).map((e) => <li key={e}>{e}</li>)}</ul>}
        <div className="my-3 max-h-80 overflow-y-auto rounded-lg border border-line"><Table empty="No number is different" cols={[{ h: "Product" }, { h: "Part number", bare: true }, { h: "Now", r: true }, { h: "New", r: true }]} rows={imp.rows.slice(0, 100).map((r) => ({ key: String(r.line), cells: [r.name, r.sku ?? "", r.from ?? "Not counted", <strong key="t" className="font-semibold">{r.to}</strong>] }))} /></div>
        <div className="flex gap-2"><button type="button" disabled={busy || !imp.rows.length} onClick={() => run(() => confirmStockCsv(imp.rows), () => setImp(null))} className="btn btn-red">Save these numbers</button><button type="button" onClick={() => setImp(null)} className="btn btn-soft">Cancel</button></div></div>}</Pad></Fold></div>
  </>;
}
