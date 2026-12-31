"use client";
import Link from "@/components/link";
import { useMemo, useState } from "react";
import { EMIRATES } from "@/core/crm";
import { broadcastEstimateFils, type WaCategory } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { createBroadcastAction } from "@/server/actions/crm-broadcast";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";

export type BroadcastTemplate = { name: string; language: string; body: string; vars: number; category: string };
export type BroadcastPreview = { inSegment: number; optedIn: number; excluded: number; sample: { name: string; company: string; emirate: string }[] };
const KINDS: { value: WaCategory; label: string; hint: string }[] = [
  { value: "marketing", label: "Marketing", hint: "Offers and news" }, { value: "utility", label: "Update", hint: "About an order or account" },
  { value: "authentication", label: "Code", hint: "Sign-in codes" }, { value: "service", label: "Service", hint: "Answers to customers" },
];
const labelCls = "flex min-w-0 flex-col gap-1.5 text-[.9375rem] font-medium", pretty = (n: string) => n.replace(/[_-]+/g, " ").replace(/^./, (c) => c.toUpperCase());
/** The people counted come from the server for the choice in the address. After a change the new choice must be counted before anything can be sent. */
export function BroadcastForm({ templates, staff, initial, preview, formKey, waReady = true }: {
  templates: BroadcastTemplate[]; staff: { id: string; name: string }[];
  initial: { tags: string; emirate: string; owner: string; category: WaCategory };
  preview: BroadcastPreview; formKey: string; waReady?: boolean;
}) {
  const [key] = useState(formKey), [tpl, setTpl] = useState(templates[0]?.name ?? ""), [tags, setTags] = useState(initial.tags), [emirate, setEmirate] = useState(initial.emirate), [owner, setOwner] = useState(initial.owner), [guess, setGuess] = useState<WaCategory>(initial.category);
  /* Option lists are built once per templates/staff change, not on every keystroke in the tags/name fields. */
  const templateOptions = useMemo(() => templates.map((x) => ({ value: x.name, label: pretty(x.name), hint: x.language.toUpperCase() })), [templates]), emirateOptions = useMemo(() => [{ value: "", label: "All emirates" }, ...EMIRATES.map((e) => ({ value: e, label: e }))], []), ownerOptions = useMemo(() => [{ value: "any", label: "Any owner" }, { value: "none", label: "No owner" }, ...staff.map((s) => ({ value: s.id, label: s.name }))], [staff]);
  const t = templates.find((x) => x.name === tpl), known = KINDS.find((k) => k.value === t?.category.toLowerCase()), category = known?.value ?? guess;
  const stale = tags !== initial.tags || emirate !== initial.emirate || owner !== initial.owner, cost = aed(broadcastEstimateFils(preview.optedIn, category)), people = `${preview.optedIn.toLocaleString("en-US")} ${preview.optedIn === 1 ? "customer" : "customers"}`;
  const count = `/admin/broadcasts/?tags=${encodeURIComponent(tags)}&emirate=${encodeURIComponent(emirate)}&owner=${encodeURIComponent(owner)}&category=${category}`;
  if (!templates.length) return <p>A group message uses a text that WhatsApp has approved, and there is none yet. Write one in WhatsApp Manager and wait for the approval. It then appears here, and you can send it or plan it for later.</p>;
  const off = !waReady || stale || !preview.optedIn;
  return <ActForm action={createBroadcastAction} className="grid gap-x-8 gap-y-5 lg:grid-cols-2"
    asks={{
      send: { title: `Send to ${people} now?`, text: `This costs about ${cost}. ${preview.excluded} people did not agree to offers and will not get it. A message that has gone out cannot be taken back.`, yes: "Send now" },
      schedule: { title: "Plan this group message?", text: `It goes to everyone who agrees to offers at that moment, about ${people} now. It costs about ${cost}. You can cancel it before it starts.`, yes: "Plan it" },
    }}>
    <input type="hidden" name="key" value={key} />
    <div className="flex min-w-0 flex-col gap-3.5"><h3 className="font-semibold">1. The message</h3>
      <label className={labelCls}>Name, for your own list<input name="name" required minLength={2} maxLength={100} placeholder="June refill offer" className="input font-normal" /></label>
      <div className={labelCls}>Approved text<ModernSelect ariaLabel="Approved template" name="template" value={tpl} onChange={setTpl} buttonClassName="w-full" options={templateOptions} /></div>
      {known ? <input type="hidden" name="category" value={known.value} /> : <div className={labelCls}>Kind of message<ModernSelect ariaLabel="Template category" name="category" value={guess} onChange={(v) => setGuess(v as WaCategory)} buttonClassName="w-full" options={KINDS} /></div>}
      {t && <div className="rounded-lg bg-greent px-3.5 py-3"><p className="mb-1 text-sm text-green">The customer sees:</p><p className="whitespace-pre-line">{t.body || "(this template has no text)"}</p></div>}
      {t && Array.from({ length: t.vars }, (_, i) => <label key={tpl + i} className={labelCls}>Text for {`{{${i + 1}}}`}<input name="v" required maxLength={500} className="input font-normal" /></label>)}
      {!!t?.vars && <p className="text-sm text-mut">Write {"{{name}}"}, {"{{company}}"} or {"{{emirate}}"} to use the customer’s own.</p>}</div>
    <div className="flex min-w-0 flex-col gap-3.5"><h3 className="font-semibold">2. Who gets it</h3>
      <label className={labelCls}>Customers with these tags<input name="tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="Everyone" className="input font-normal" /></label>
      <div className="grid gap-3.5 sm:grid-cols-2"><div className={labelCls}>Emirate<ModernSelect ariaLabel="Emirate" name="emirate" value={emirate} onChange={setEmirate} buttonClassName="w-full" options={emirateOptions} /></div>
        <div className={labelCls}>Owner<ModernSelect ariaLabel="Customer owner" name="owner" value={owner} onChange={setOwner} buttonClassName="w-full" options={ownerOptions} /></div></div>
      <div role="status" className={`rounded-lg px-3.5 py-3 ${stale ? "bg-warnt" : preview.optedIn ? "bg-bluet" : "bg-soft"}`}>{stale ? <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><p className="min-w-0 flex-1 basis-48 font-medium">You changed who gets it. Count them again before sending.</p><Link href={count} scroll={false} className="btn btn-tint">Count them</Link></div>
        : preview.optedIn ? <><p><strong className="font-semibold">{people} will get this.</strong> It costs about {cost}.</p>{preview.excluded > 0 && <p className="mt-0.5 text-sm text-mut">{preview.excluded.toLocaleString("en-US")} others did not agree to offers, so they are left out.</p>}{preview.sample.length > 0 && <p className="mt-0.5 text-sm text-mut">For example {preview.sample.map((c) => c.company || c.name).join(", ")}.</p>}</>
        : <p><strong className="font-semibold">Nobody here has agreed to offers yet.</strong> A customer agrees on their customer page, or by sending START on WhatsApp.</p>}</div>
      {(tags.trim() || emirate || owner !== "any") && <button type="button" onClick={() => { setTags(""); setEmirate(""); setOwner("any"); }} className="self-start text-[.9375rem] font-semibold text-blue hover:underline">Choose everyone again</button>}</div>
    <div className="flex flex-col gap-3.5 border-t border-line pt-4 lg:col-span-2"><h3 className="font-semibold">3. When</h3>
      <div className="flex flex-wrap items-end gap-2.5"><button name="mode" value="send" disabled={off} className="btn btn-wa">Send now</button><span className="hidden self-center px-1 text-mut sm:block">or</span>
        <label className={labelCls}>Day<input name="date" type="date" className="input font-normal" /></label><label className={labelCls}>Time in Dubai<input name="time" type="time" defaultValue="09:00" className="input font-normal" /></label>
        <button name="mode" value="schedule" disabled={off} className="btn btn-soft">Send on this day</button><button name="mode" value="draft" className="btn btn-soft sm:ml-auto">Save as draft</button></div>
      {!waReady && <p className="text-sm text-mut">WhatsApp is not connected yet, so only a draft can be saved.</p>}</div>
  </ActForm>;
}
