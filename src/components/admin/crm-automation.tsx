"use client";
import { useMemo, useState } from "react";
import { ORDER_STATUS, SOURCES, STAGES } from "@/core/crm";
import { ACTION_KINDS, ACTION_WORD, CONV_STATUS, CONV_WORD, PRIORITIES, TRIGGERS, TRIGGER_WORD, type AutomationAction, type Trigger } from "@/core/crm-plus";
import { saveAutomationAction } from "@/server/actions/crm-automation";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";

export type AutomationDraft = {
  id: string | null; name: string; enabled: boolean; trigger: Trigger; keyword: string; noReplyMinutes: number;
  stage: string; orderStatus: string; conditions: { tag: string; source: string; stage: string }; actions: AutomationAction[];
};
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), labelCls = "flex min-w-0 flex-col gap-1.5 text-[.9375rem] font-medium";
const ASK: Partial<Record<AutomationAction["kind"], [string, string]>> = {
  tag: ["Which tag?", "vip"], note: ["What should the note say?", "{{name}} asked for a price"], task: ["What needs doing? The owner has until tomorrow.", "Call the customer"],
  reminder: ["Minutes until the follow-up, or a text", "60"], "quick-reply": ["What should the answer say?", "Hello {{name}}, thank you. We answer shortly."], webhook: ["Web address, starting with https", "https://"],
};
/* Static option lists live at module scope: rebuilding them per step per keystroke was O(rows x options) allocation for identical arrays. */
const opt = (l: readonly string[]) => l.map((v) => ({ value: v, label: v })), TRIGGER_OPTIONS = TRIGGERS.map((t) => ({ value: t, label: TRIGGER_WORD[t] })), STAGE_OPTIONS = [{ value: "", label: "Any stage" }, ...opt(STAGES)], ORDER_OPTIONS = [{ value: "", label: "Any status" }, ...opt(ORDER_STATUS)], SOURCE_OPTIONS = [{ value: "", label: "Anywhere" }, ...Object.entries(SOURCES).map(([value, l]) => ({ value, label: l }))], ACTION_OPTIONS = ACTION_KINDS.map((k) => ({ value: k, label: ACTION_WORD[k] })),
  STATE_OPTIONS = [...CONV_STATUS.map((v) => ({ value: v, label: `Chat: ${CONV_WORD[v]}` })), ...STAGES.map((v) => ({ value: v, label: `Enquiry: ${v}` }))], PRIORITY_OPTIONS = PRIORITIES.map((v) => ({ value: v, label: cap(v) }));
/** A template and its blanks are kept as one text: name|first|second. */
function TemplateValue({ value, templates, onChange }: { value: string; templates: { name: string; vars: number }[]; onChange: (v: string) => void }) {
  const [name = "", ...rest] = value.split("|").map((x) => x.trim()), t = templates.find((x) => x.name === name), put = (n: string, blanks: string[]) => onChange([n, ...blanks].join("|"));
  if (!templates.length) return <label className={labelCls}>Name of the approved template<input name="value" value={value} onChange={(e) => onChange(e.target.value)} maxLength={1000} className="input font-normal" /></label>;
  return <div className="grid gap-2.5"><input type="hidden" name="value" value={value} /><div className={labelCls}>Which template?<ModernSelect ariaLabel="Template" value={name} onChange={(v) => put(v, Array.from({ length: templates.find((x) => x.name === v)?.vars ?? 0 }, () => "{{name}}"))} placeholder="Choose a template" buttonClassName="w-full" options={templates.map((x) => ({ value: x.name, label: cap(x.name.replace(/[_-]+/g, " ")) }))} /></div>
    {Array.from({ length: t?.vars ?? 0 }, (_, i) => <label key={i} className={labelCls}>Text for {`{{${i + 1}}}`}<input value={rest[i] ?? ""} onChange={(e) => put(name, Array.from({ length: t!.vars }, (_, j) => (j === i ? e.target.value.replace(/\|/g, "/") : rest[j] ?? "")))} className="input font-normal" /></label>)}</div>;
}
export function AutomationForm({ draft, staff, templates }: { draft: AutomationDraft; staff: { id: string; name: string }[]; templates: { name: string; vars: number }[] }) {
  const staffOptions = useMemo(() => staff.map((s) => ({ value: s.id, label: s.name })), [staff]);
  const [trigger, setTrigger] = useState<Trigger>(draft.trigger);
  const [actions, setActions] = useState<AutomationAction[]>(draft.actions.length ? draft.actions : [{ kind: "note", value: "" }]);
  const set = (i: number, patch: Partial<AutomationAction>) => setActions((l) => l.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const pick = (i: number, a: AutomationAction, label: string, options: { value: string; label: string }[]) => <div className={labelCls}>{label}<ModernSelect ariaLabel={label} name="value" value={a.value} onChange={(v) => set(i, { value: v })} placeholder="Choose" buttonClassName="w-full" options={options} /></div>;
  return <ActForm action={saveAutomationAction.bind(null, draft.id)} className="grid gap-5">
    <div className="grid gap-3.5 lg:grid-cols-2">
      <label className={labelCls}>Name<input name="name" required minLength={2} maxLength={100} defaultValue={draft.name} placeholder="Price question" className="input font-normal" /></label>
      <div className={labelCls}>1. When this happens<ModernSelect ariaLabel="When this happens" name="trigger" value={trigger} onChange={(v) => setTrigger(v as Trigger)} buttonClassName="w-full" options={TRIGGER_OPTIONS} /></div>
      {trigger === "inbound-keyword" && <label className={labelCls}>Which word or phrase?<input name="keyword" required maxLength={80} defaultValue={draft.keyword} placeholder="price" className="input font-normal" /></label>}
      {trigger === "no-reply" && <label className={labelCls}>After how many minutes?<input name="noReplyMinutes" type="number" min={1} max={10080} defaultValue={draft.noReplyMinutes} className="input font-normal" /></label>}
      {trigger === "lead-stage" && <div className={labelCls}>To which stage?<ModernSelect ariaLabel="Enquiry stage" name="stage" defaultValue={draft.stage} buttonClassName="w-full" options={STAGE_OPTIONS} /></div>}
      {trigger === "order-status" && <div className={labelCls}>To which status?<ModernSelect ariaLabel="Order status" name="orderStatus" defaultValue={draft.orderStatus} buttonClassName="w-full" options={ORDER_OPTIONS} /></div>}
    </div>
    <div role="group" aria-label="Only for" className="grid gap-3.5 border-t border-line pt-4"><h3 className="font-semibold">2. Only for some customers <span className="font-normal text-mut">(optional)</span></h3>
      <div className="grid gap-3.5 sm:grid-cols-3"><label className={labelCls}>With this tag<input name="condTag" maxLength={40} defaultValue={draft.conditions.tag} placeholder="Any" className="input font-normal" /></label>
        <div className={labelCls}>Who came from<ModernSelect ariaLabel="Enquiry source" name="condSource" defaultValue={draft.conditions.source} buttonClassName="w-full" options={SOURCE_OPTIONS} /></div>
        <div className={labelCls}>Whose enquiry is at<ModernSelect ariaLabel="Enquiry stage condition" name="condStage" defaultValue={draft.conditions.stage} buttonClassName="w-full" options={STAGE_OPTIONS} /></div></div></div>
    <div role="group" aria-label="Then do this" className="grid gap-3.5 border-t border-line pt-4"><h3 className="font-semibold">3. Then do this</h3>
      {actions.map((a, i) => <div key={i} className="grid items-start gap-3 rounded-lg bg-soft p-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_8.5rem_auto]">
        <div className={labelCls}>Step {i + 1}<ModernSelect ariaLabel={`Step ${i + 1}`} name="kind" value={a.kind} onChange={(v) => set(i, { kind: v as AutomationAction["kind"], value: "" })} buttonClassName="w-full" options={ACTION_OPTIONS} /></div>
        {a.kind === "assign" ? pick(i, a, "To whom?", staffOptions) : a.kind === "status" ? pick(i, a, "To what?", STATE_OPTIONS) : a.kind === "priority" ? pick(i, a, "Which priority?", PRIORITY_OPTIONS) : a.kind === "template" ? <TemplateValue value={a.value} templates={templates} onChange={(v) => set(i, { value: v })} />
          : <label className={labelCls}>{ASK[a.kind]![0]}<input name="value" value={a.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={ASK[a.kind]![1]} maxLength={1000} className="input font-normal" /></label>}
        <label className={labelCls}>Wait, minutes<input name="wait" type="number" min={0} max={43200} value={a.waitMinutes ?? 0} onChange={(e) => set(i, { waitMinutes: Number(e.target.value) || undefined })} className="input font-normal" /></label>
        {actions.length > 1 ? <button type="button" aria-label={`Remove step ${i + 1}`} onClick={() => setActions((l) => l.filter((_, j) => j !== i))} className="btn btn-soft lg:mt-[1.875rem]">Remove</button> : <span className="max-lg:hidden" />}
      </div>)}
      {actions.length < 10 && <button type="button" onClick={() => setActions((l) => [...l, { kind: "note", value: "" }])} className="btn btn-soft justify-self-start">Add another step</button>}
      <p className="text-sm text-mut">In a text, {"{{name}}"} and {"{{company}}"} become the customer’s own. An answer on WhatsApp goes out only within 24 hours of the customer’s last message, and a template only to customers who agreed to offers.</p></div>
    <details className="border-t border-line pt-2"><summary className="inline-flex min-h-11 items-center font-semibold text-blue">Try it with an example first</summary>
      <div className="grid items-end gap-3.5 pt-1 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]"><label className={labelCls}>The customer writes<input name="sampleText" placeholder="What is the price?" className="input font-normal" /></label><label className={labelCls}>Their tags<input name="sampleTags" placeholder="vip" className="input font-normal" /></label><label className={labelCls}>Minutes waited<input name="sampleWaiting" type="number" min={0} className="input font-normal" /></label><button name="mode" value="dry" className="btn btn-soft">Try it</button></div><p className="mt-2 text-sm text-mut">Nothing is changed or sent.</p></details>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-4"><button name="mode" value="save" className="btn btn-red">{draft.id ? "Save changes" : "Save automatic action"}</button><label className="inline-flex min-h-11 items-center gap-2.5 font-medium"><input name="enabled" type="checkbox" defaultChecked={draft.enabled} className="check" />Switched on</label></div>
  </ActForm>;
}
