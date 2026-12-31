"use client";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { applyCustomerImport, bulkCustomers, previewCustomerImport, type ImportPreview } from "@/server/actions/crm-contacts";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
import { confirmBox } from "../ui/confirm";

/** Wraps the customers table: ticking rows (or the header box) brings up the bulk bar. The server checks roles and own-only again, whatever is ticked here. */
export function BulkCustomers({ children, staff, canAssign }: { children: React.ReactNode; staff: { id: string; name: string }[]; canAssign: boolean }) {
  const box = useRef<HTMLDivElement>(null), [ids, setIds] = useState<string[]>([]), [tag, setTag] = useState(""), [to, setTo] = useState("");
  const sync = () => {
    const root = box.current; if (!root) return;
    const all = root.querySelector<HTMLInputElement>("[data-select-all]"), rows = [...root.querySelectorAll<HTMLInputElement>("[data-customer-id]")];
    setIds(rows.filter((r) => r.checked).map((r) => r.dataset.customerId!));
    if (all) { all.checked = rows.length > 0 && rows.every((r) => r.checked); all.indeterminate = rows.some((r) => r.checked) && !all.checked; }
  };
  const staffOptions = useMemo(() => [{ value: "", label: "Choose a person" }, ...staff.map((s) => ({ value: s.id, label: cap(s.name) }))], [staff]);
  const onChange = (e: React.ChangeEvent) => {
    /* Only tick boxes matter: any other change bubbling up from the table (typing in a field) must not scan every row and re-render. */
    const t = e.target as HTMLInputElement, root = box.current; if (!root || t.type !== "checkbox" || (t.dataset.customerId === undefined && t.dataset.selectAll === undefined)) return;
    if (t.dataset.selectAll !== undefined && t.type === "checkbox") for (const r of root.querySelectorAll<HTMLInputElement>("[data-customer-id]")) r.checked = t.checked;
    sync();
  };
  const clear = () => { const root = box.current; if (root) for (const r of root.querySelectorAll<HTMLInputElement>("[data-customer-id],[data-select-all]")) { r.checked = false; r.indeterminate = false; } setIds([]); setTag(""); };
  const hidden = (op: string) => <>{ids.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}<input type="hidden" name="op" value={op} /><input type="hidden" name="confirm" value="1" /></>;
  const n = ids.length, word = n === 1 ? "customer" : "customers";
  return <div ref={box} onChange={onChange}>{children}
    {n > 0 && <div className="savebar pop !items-end" role="region" aria-label="Change all ticked customers">
      <p className="flex w-full flex-wrap items-center gap-2 font-semibold">{n} {word} ticked<button type="button" onClick={clear} className="inline-flex min-h-9 items-center px-2 font-semibold text-blue hover:underline">Untick all</button></p>
      <ActForm action={bulkCustomers} className="flex flex-wrap items-end gap-2" onDone={clear}>
        {hidden("tag")}
        <label className="flex flex-col gap-1 text-sm font-medium">Tag<input name="tag" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="vip" className="input min-h-11" /></label>
        <button className="btn btn-soft min-h-11" disabled={!tag.trim()}>Add tag</button>
      </ActForm>
      {canAssign && <ActForm action={bulkCustomers} className="flex flex-wrap items-end gap-2" onDone={clear} ask={{ title: `Give ${n} ${word} to someone else?`, text: "Their open enquiries and chats move too. Closed enquiries keep their history.", yes: "Give them over" }}>
        {hidden("assign")}<input type="hidden" name="staffId" value={to} />
        <div className="flex min-w-44 flex-col gap-1 text-sm font-medium"><span>Give to</span><ModernSelect ariaLabel="Give to" value={to} onChange={setTo} placeholder="Choose a person" className="block min-w-0" buttonClassName="w-full" options={staffOptions} /></div>
        <button className="btn btn-soft min-h-11" disabled={!to}>Give</button>
      </ActForm>}
      <ActForm action={bulkCustomers} onDone={clear} ask={{ title: `Stop group messages to ${n} ${word}?`, text: "They get no more group messages. You can still answer them in a chat.", yes: "Stop messages", danger: true }}>
        {hidden("optout")}
        <button className="btn btn-soft min-h-11">Stop group messages</button>
      </ActForm>
    </div>}
  </div>;
}

/** CSV import with a preview first. Nothing is saved until Apply, and applying the same file twice changes nothing the second time. */
export function ImportCustomers({ fieldKeys }: { fieldKeys: string[] }) {
  const router = useRouter(), [csv, setCsv] = useState(""), [name, setName] = useState(""), [prev, setPrev] = useState<ImportPreview | null>(null), [applied, setApplied] = useState(false), [busy, start] = useTransition();
  const form = () => { const f = new FormData(); f.set("csv", csv); return f; };
  const toast = (ok: boolean, text: string) => dispatchEvent(new CustomEvent("lsc-toast", { detail: ok ? { ok: true, at: Date.now(), msg: text } : { ok: false, at: Date.now(), error: text } }));
  const preview = () => start(async () => { const r = await previewCustomerImport(form()); setPrev(r); setApplied(false); if (!r.ok) toast(false, r.error); });
  const apply = async () => {
    if (!prev?.ok) return;
    if (!(await confirmBox({ title: "Import these customers?", text: `${prev.create} new, ${prev.update} updated, ${prev.skip} already up to date${prev.error ? `, ${prev.error} rows with a mistake are left out` : ""}. An empty cell never deletes anything.`, yes: "Save customers" }))) return;
    start(async () => { const f = form(); f.set("confirm", "1"); const r = await applyCustomerImport(f); setPrev(r); if (r.ok) { toast(true, r.msg ?? "Imported"); setApplied(true); router.refresh(); } else toast(false, r.error); });
  };
  return <div className="grid gap-3">
    <p className="max-w-[90ch]">Make a list in Excel, save it as CSV and choose it here. You see what will change before anything is saved. A phone number that is already here is updated, never added twice.</p>
    <details><summary className="inline-flex min-h-9 cursor-pointer items-center font-semibold text-blue hover:underline">Which columns can the file have?</summary><p className="mt-1 max-w-[90ch] text-mut">The first line names the columns: <code>name, phone, company, email, emirate, address, tags, consent, owner_email</code>{fieldKeys.length ? <> and your own fields <code>{fieldKeys.join(", ")}</code></> : null}. Only name and phone are needed. Consent is <code>opted-in</code> or <code>opted-out</code>. The owner is the email of a staff member, and only HR and admins can set it.</p></details>
    <div className="flex flex-wrap items-center gap-2.5">
      <label className="btn btn-soft min-h-11 cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">Choose the file<input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; setName(file.name); setCsv(await file.text()); setPrev(null); setApplied(false); }} /></label>
      {name && <span className="font-medium break-all">{name}</span>}
      <button type="button" className="btn btn-tint min-h-11" disabled={!csv.trim() || busy} onClick={preview}>{busy ? "Checking" : "Check the file"}</button>
      {prev?.ok && <button type="button" className="btn btn-red min-h-11" disabled={busy || applied || (!prev.create && !prev.update)} onClick={apply}>Save these customers</button>}
    </div>
    <label className="flex flex-col gap-1.5 text-sm font-medium">Or paste the lines here<textarea value={csv} onChange={(e) => { setCsv(e.target.value); setPrev(null); setApplied(false); }} rows={5} className="input font-mono text-sm" placeholder={"name,phone,company,emirate,tags,consent\nAli,+9715…,ABC Trading,Dubai,vip,opted-in"} /></label>
    {prev && !prev.ok && <p role="alert" className="font-medium text-bad">{prev.error}</p>}
    {prev?.ok && <div className="rounded-lg bg-soft px-4 py-3" role="status">
      <p className="font-semibold">{prev.create} new, {prev.update} to update, {prev.skip} already up to date, {prev.error} with a mistake</p>
      {prev.errors.length > 0 && <ul className="mt-1.5 list-disc pl-5 text-sm">{prev.errors.map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}{prev.error > prev.errors.length && <li>and {prev.error - prev.errors.length} more</li>}</ul>}
    </div>}
  </div>;
}
