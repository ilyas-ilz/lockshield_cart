"use client";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { EMIRATES } from "@/core/crm";
import { broadcastEstimateFils, type WaCategory } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { createBroadcastAction } from "@/server/actions/crm-broadcast";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export type BroadcastTemplate = { name: string; language: string; body: string; vars: number };
export type BroadcastPreview = { inSegment: number; optedIn: number; excluded: number; sample: { name: string; company: string; emirate: string }[] };
const CATEGORIES: { value: WaCategory; label: string; hint: string }[] = [
  { value: "marketing", label: "Marketing", hint: "Offers, news" }, { value: "utility", label: "Utility", hint: "Order/account update" },
  { value: "authentication", label: "Authentication", hint: "Codes" }, { value: "service", label: "Service", hint: "Service replies" },
];
/** Create form. The audience counts come from the server preview for the segment in the address; changing the segment asks for a fresh preview before the numbers can be trusted. */
export function BroadcastForm({ templates, staff, initial, preview, waReady = true }: {
  templates: BroadcastTemplate[]; staff: { id: string; name: string }[];
  initial: { tags: string; emirate: string; owner: string; category: WaCategory };
  preview: BroadcastPreview; waReady?: boolean;
}) {
  const uid = useId();
  const [tpl, setTpl] = useState(templates[0]?.name ?? ""), [tags, setTags] = useState(initial.tags), [emirate, setEmirate] = useState(initial.emirate), [owner, setOwner] = useState(initial.owner), [category, setCategory] = useState<WaCategory>(initial.category);
  /* Option lists are built once per templates/staff change, not on every keystroke in the tags/name fields. */
  const templateOptions = useMemo(() => templates.map((x) => ({ value: x.name, label: cap(x.name), hint: x.language.toUpperCase() })), [templates]), emirateOptions = useMemo(() => [{ value: "", label: "All emirates" }, ...EMIRATES.map((e) => ({ value: e, label: cap(e) }))], []), ownerOptions = useMemo(() => [{ value: "any", label: "Any owner" }, { value: "none", label: "No owner" }, ...staff.map((s) => ({ value: s.id, label: cap(s.name) }))], [staff]);
  const t = templates.find((x) => x.name === tpl);
  const stale = tags !== initial.tags || emirate !== initial.emirate || owner !== initial.owner;
  const previewHref = `/admin/broadcasts/?tags=${encodeURIComponent(tags)}&emirate=${encodeURIComponent(emirate)}&owner=${encodeURIComponent(owner)}&category=${category}#new`;
  if (!templates.length) return <div className="grid gap-3">
    <p className="rounded-2xl bg-soft px-4 py-3 font-medium">No approved WhatsApp templates yet. Broadcasts can only use Meta-approved templates.</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled title="Connect WhatsApp and get a template approved first" className="btn cursor-not-allowed border border-line bg-soft text-mut">Send now</button>
      <button type="button" disabled title="Connect WhatsApp and get a template approved first" className="btn cursor-not-allowed border border-line bg-soft text-mut">Schedule</button>
    </div>
  </div>;
  return <ActForm action={createBroadcastAction} className="flex flex-col gap-4"
    asks={{
      send: { title: `Send to ${preview.optedIn} opted-in customers?`, text: `Estimated cost ${aed(broadcastEstimateFils(preview.optedIn, category))} (estimate only — Meta bills the real category). ${preview.excluded} people in this audience have not opted in and will not get it. Sending goes in small batches and cannot be undone for messages already sent.`, yes: "Send now" },
      schedule: { title: "Schedule this broadcast?", text: `It will go to customers who are opted in at send time (about ${preview.optedIn} now, estimated ${aed(broadcastEstimateFils(preview.optedIn, category))}). You can cancel it before it starts.`, yes: "Schedule it" },
    }}>
    <label className="flex flex-col gap-1.5 text-[.9375rem] font-medium">Broadcast name<input name="name" required minLength={2} maxLength={100} placeholder="e.g. June extinguisher refill offer" className="input" /></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Approved template</span><ModernSelect ariaLabel="Approved template" name="template" value={tpl} onChange={setTpl} className="block min-w-0" buttonClassName="w-full" options={templateOptions} /></div>
      <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Template category <span className="font-normal text-mut">(for the cost estimate)</span></span><ModernSelect ariaLabel="Template category" name="category" value={category} onChange={(v) => setCategory(v as WaCategory)} className="block min-w-0" buttonClassName="w-full" options={CATEGORIES} /></div>
    </div>
    {t && <p className="rounded-2xl border border-line bg-greent p-4 whitespace-pre-line shadow-sm">{t.body || "(template has no body text)"}</p>}
    {t && Array.from({ length: t.vars }, (_, i) => <label key={tpl + i} className="flex flex-col gap-1.5 text-sm font-medium">Text for {`{{${i + 1}}}`} <span className="font-normal text-mut">You can use {"{{name}}"}, {"{{company}}"}, {"{{emirate}}"} — filled per customer.</span><input name="v" required maxLength={500} className="input" /></label>)}
    <section role="group" aria-labelledby={`${uid}-audience`} className="rounded-3xl border border-line bg-white p-4 shadow-[0_10px_30px_-18px_rgb(15_16_19/.35)] sm:p-5">
      <h3 id={`${uid}-audience`} className="mb-4 text-[.9375rem] font-semibold">Audience</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">Tags (all must match)<input name="tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="vip, amc-2027" className="input" /></label>
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Emirate</span><ModernSelect ariaLabel="Emirate" name="emirate" value={emirate} onChange={setEmirate} className="block min-w-0" buttonClassName="w-full" options={emirateOptions} /></div>
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Customer owner</span><ModernSelect ariaLabel="Customer owner" name="owner" value={owner} onChange={setOwner} className="block min-w-0" buttonClassName="w-full" options={ownerOptions} /></div>
      </div>
      {(tags.trim() || emirate || owner !== "any") && <p className="mt-3.5 flex flex-wrap items-center gap-1.5" aria-label="Active audience filters">
        {tags.trim() && <span className="rounded-full bg-soft px-2.5 py-1 text-[.8125rem] font-semibold">Tags: {tags.trim()}</span>}
        {emirate && <span className="rounded-full bg-soft px-2.5 py-1 text-[.8125rem] font-semibold">{cap(emirate)}</span>}
        {owner !== "any" && <span className="rounded-full bg-soft px-2.5 py-1 text-[.8125rem] font-semibold">{owner === "none" ? "No owner" : cap(staff.find((s) => s.id === owner)?.name ?? "Owner")}</span>}
        <button type="button" onClick={() => { setTags(""); setEmirate(""); setOwner("any"); }} className="press inline-flex min-h-9 items-center rounded-full px-2.5 text-[.8125rem] font-semibold underline underline-offset-3 hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2">Clear audience</button>
      </p>}
      <p className="mt-3 text-[.9375rem]" role="status">
        {stale ? <>Audience changed — <Link href={previewHref} className="press inline-flex min-h-9 items-center rounded-full bg-soft px-3 font-semibold underline underline-offset-3 hover:bg-[#e2e4e9] focus-visible:outline-2 focus-visible:outline-offset-2">Preview the new audience</Link> to see who will get it before sending.</>
          : <><strong>{preview.optedIn}</strong> opted-in {preview.optedIn === 1 ? "customer" : "customers"} will get this. <strong>{preview.excluded}</strong> in this audience {preview.excluded === 1 ? "has" : "have"} not opted in and will be left out (of {preview.inSegment} total). Estimated cost <strong>{aed(broadcastEstimateFils(preview.optedIn, category))}</strong> — estimate only, Meta bills the real category and country.
            {preview.sample.length > 0 && <span className="block text-sm text-mut">Includes: {preview.sample.map((c) => c.company || c.name).join(", ")}{preview.optedIn > preview.sample.length ? "…" : ""}</span>}</>}
      </p>
    </section>
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">Send on (for schedule)<input name="date" type="date" className="input" /></label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">At (Dubai time)<input name="time" type="time" defaultValue="09:00" className="input" /></label>
    </div>
    {!waReady && <p className="text-sm text-mut">You can still save a draft for later.</p>}
    <div className="flex flex-wrap gap-2">
      <button name="mode" value="send" disabled={!waReady || stale || !preview.optedIn} title={!waReady ? "Connect WhatsApp first — deferred by owner decision" : undefined} className="btn btn-wa disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-soft disabled:text-mut disabled:opacity-100">Send now</button>
      <button name="mode" value="schedule" disabled={!waReady || stale || !preview.optedIn} title={!waReady ? "Connect WhatsApp first — deferred by owner decision" : undefined} className="btn btn-soft disabled:cursor-not-allowed disabled:border disabled:border-line disabled:bg-soft disabled:text-mut disabled:opacity-100">Schedule</button>
      <button name="mode" value="draft" className="btn btn-soft">{waReady ? "Save draft" : "Save draft for later"}</button>
    </div>
    {!preview.optedIn && !stale && <p className="text-sm text-warn">Nobody in this audience has opted in yet, so sending is switched off. Customers opt in from their customer page, or by replying START on WhatsApp.</p>}
  </ActForm>;
}
