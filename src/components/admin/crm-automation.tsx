"use client";
import { useId, useMemo, useState } from "react";
import { ORDER_STATUS, SOURCES, STAGES } from "@/core/crm";
import { ACTION_KINDS, TRIGGERS, type AutomationAction, type Trigger } from "@/core/crm-plus";
import { saveAutomationAction } from "@/server/actions/crm-automation";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

export type AutomationDraft = {
  id: string | null; name: string; enabled: boolean; trigger: Trigger; keyword: string; noReplyMinutes: number;
  stage: string; orderStatus: string; conditions: { tag: string; source: string; stage: string }; actions: AutomationAction[];
};
const TRIGGER_WORDS: Record<Trigger, string> = {
  "inbound-keyword": "Customer writes a keyword on WhatsApp", "new-contact": "New customer/contact appears", "new-lead": "New lead arrives",
  "no-reply": "Chat waiting too long with no reply", "lead-stage": "Lead moves to a stage", "order-status": "Order status changes",
};
const ACTION_WORDS: Record<string, string> = {
  assign: "Assign to staff", tag: "Add tag", status: "Set chat status / lead stage", priority: "Set chat priority", note: "Add internal note",
  task: "Create task", reminder: "Reminder / follow-up", "quick-reply": "WhatsApp quick reply (24h window only)", template: "WhatsApp approved template (opted-in only)", webhook: "Webhook (https, signed)",
};
const ACTION_HINT: Record<string, string> = {
  assign: "Pick the person below", tag: "e.g. vip", status: "open, pending, resolved, snoozed — or a lead stage like Quoted", priority: "low, normal, high or urgent",
  note: "Internal note text. {{name}} and {{company}} work.", task: "Task title (given to the owner, due tomorrow)", reminder: "Minutes until follow-up, or reminder text",
  "quick-reply": "Message text. Only sent inside the 24-hour window.", template: "Approved template name, blanks after | like: offer_june|{{name}}", webhook: "https://… address that receives a signed POST",
};
/* Static option lists live at module scope: rebuilding them per action row per keystroke was O(rows x options) allocation for identical arrays. */
const TRIGGER_OPTIONS = TRIGGERS.map((t) => ({ value: t, label: cap(TRIGGER_WORDS[t]) })), STAGE_OPTIONS = [{ value: "", label: "Any stage change" }, ...STAGES.map((s) => ({ value: s, label: cap(s) }))], ORDER_OPTIONS = [{ value: "", label: "Any status change" }, ...ORDER_STATUS.map((s) => ({ value: s, label: cap(s) }))], SOURCE_OPTIONS = [{ value: "", label: "Any source" }, ...Object.entries(SOURCES).map(([value, l]) => ({ value, label: cap(l) }))], COND_STAGE_OPTIONS = [{ value: "", label: "Any stage" }, ...STAGES.map((s) => ({ value: s, label: cap(s) }))], ACTION_OPTIONS = ACTION_KINDS.map((k) => ({ value: k, label: cap(ACTION_WORDS[k]!) }));
export function AutomationForm({ draft, staff }: { draft: AutomationDraft; staff: { id: string; name: string }[] }) {
  const staffOptions = useMemo(() => [{ value: "", label: "Choose a person" }, ...staff.map((s) => ({ value: s.id, label: cap(s.name) }))], [staff]);
  const uid = useId();
  const [trigger, setTrigger] = useState<Trigger>(draft.trigger);
  const [actions, setActions] = useState<AutomationAction[]>(draft.actions.length ? draft.actions : [{ kind: "note", value: "" }]);
  const set = (i: number, patch: Partial<AutomationAction>) => setActions((l) => l.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return <ActForm action={saveAutomationAction.bind(null, draft.id)} className="flex flex-col gap-4">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1.5 text-sm font-medium">Automation name<input name="name" required minLength={2} maxLength={100} defaultValue={draft.name} placeholder="e.g. Price keyword → tag and assign" className="input" /></label>
      <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">When this happens</span><ModernSelect ariaLabel="When this happens" name="trigger" value={trigger} onChange={(v) => setTrigger(v as Trigger)} className="block min-w-0" buttonClassName="w-full" options={TRIGGER_OPTIONS} /></div>
    </div>
    {trigger === "inbound-keyword" && <label className="flex flex-col gap-1.5 text-sm font-medium">Keyword or phrase<input name="keyword" required maxLength={80} defaultValue={draft.keyword} placeholder="e.g. price" className="input" /></label>}
    {trigger === "no-reply" && <label className="flex flex-col gap-1.5 text-sm font-medium">Waiting at least (minutes)<input name="noReplyMinutes" type="number" min={1} max={10080} defaultValue={draft.noReplyMinutes} className="input" /></label>}
    {trigger === "lead-stage" && <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Lead stage</span><ModernSelect ariaLabel="Lead stage" name="stage" defaultValue={draft.stage} className="block min-w-0" buttonClassName="w-full" options={STAGE_OPTIONS} /></div>}
    {trigger === "order-status" && <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Order status</span><ModernSelect ariaLabel="Order status" name="orderStatus" defaultValue={draft.orderStatus} className="block min-w-0" buttonClassName="w-full" options={ORDER_OPTIONS} /></div>}
    <section role="group" aria-labelledby={`${uid}-conditions`} className="rounded-3xl border border-line bg-white p-4 shadow-[0_10px_30px_-18px_rgb(15_16_19/.35)] sm:p-5">
      <h3 id={`${uid}-conditions`} className="mb-4 text-[.9375rem] font-semibold">Only if (optional)</h3>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">Customer/chat has tag<input name="condTag" maxLength={40} defaultValue={draft.conditions.tag} className="input" /></label>
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Lead source</span><ModernSelect ariaLabel="Lead source" name="condSource" defaultValue={draft.conditions.source} className="block min-w-0" buttonClassName="w-full" options={SOURCE_OPTIONS} /></div>
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Lead stage</span><ModernSelect ariaLabel="Lead stage condition" name="condStage" defaultValue={draft.conditions.stage} className="block min-w-0" buttonClassName="w-full" options={COND_STAGE_OPTIONS} /></div>
      </div>
    </section>
    <section role="group" aria-labelledby={`${uid}-actions`} className="flex flex-col gap-3">
      <h3 id={`${uid}-actions`} className="text-[.9375rem] font-semibold">Then do this (up to 10 actions)</h3>
      {actions.map((a, i) => <div key={i} className="grid items-end gap-3 rounded-3xl border border-line bg-white p-4 shadow-[0_10px_30px_-18px_rgb(15_16_19/.35)] transition-shadow hover:shadow-[0_16px_36px_-18px_rgb(15_16_19/.4)] sm:grid-cols-[1fr_1.4fr_auto_auto]">
        <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Action {i + 1}</span><ModernSelect ariaLabel={`Action ${i + 1}`} name="kind" value={a.kind} onChange={(v) => set(i, { kind: v as AutomationAction["kind"], value: "" })} className="block min-w-0" buttonClassName="w-full" options={ACTION_OPTIONS} /></div>
        {a.kind === "assign"
          ? <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Person</span><ModernSelect ariaLabel="Person" name="value" value={a.value} onChange={(v) => set(i, { value: v })} placeholder="Choose a person" className="block min-w-0" buttonClassName="w-full" options={staffOptions} /></div>
          : <label className="flex flex-col gap-1.5 text-sm font-medium">Value<input name="value" value={a.value} onChange={(e) => set(i, { value: e.target.value })} placeholder={ACTION_HINT[a.kind]} maxLength={1000} className="input" /></label>}
        <label className="flex flex-col gap-1.5 text-sm font-medium">Wait (min)<input name="wait" type="number" min={0} max={43200} value={a.waitMinutes ?? 0} onChange={(e) => set(i, { waitMinutes: Number(e.target.value) || undefined })} className="input w-24" /></label>
        <button type="button" disabled={actions.length === 1} title={actions.length === 1 ? "At least one action is needed" : `Remove action ${i + 1}`} aria-label={`Remove action ${i + 1}`} onClick={() => setActions((l) => l.filter((_, j) => j !== i))} className="btn border border-red/50 bg-redt font-semibold whitespace-nowrap text-bad hover:bg-[#f8d7d7] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-line disabled:bg-soft disabled:font-medium disabled:text-mut">Remove</button>
      </div>)}
      {actions.length < 10 && <button type="button" onClick={() => setActions((l) => [...l, { kind: "note", value: "" }])} className="btn btn-soft self-start">Add action</button>}
    </section>
    <label className="press inline-flex min-h-11 w-fit cursor-pointer items-center gap-2.5 self-start rounded-full border border-line bg-soft px-4 text-[.9375rem] font-semibold transition-colors hover:bg-[#e2e4e9] has-[:checked]:border-[#0b5c3c] has-[:checked]:bg-greent has-[:checked]:text-green has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"><input name="enabled" type="checkbox" defaultChecked={draft.enabled} className="check size-5 shrink-0" />Switched on</label>
    <section role="group" aria-labelledby={`${uid}-dry-run`} className="rounded-3xl border border-line bg-soft p-4 sm:p-5">
      <h3 id={`${uid}-dry-run`} className="mb-4 text-[.9375rem] font-semibold">Dry run with a sample (changes nothing)</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">Sample message<input name="sampleText" placeholder="e.g. What is the price?" className="input" /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">Sample tags<input name="sampleTags" placeholder="vip" className="input" /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">Sample waiting (min)<input name="sampleWaiting" type="number" min={0} className="input" /></label>
      </div>
    </section>
    <div className="flex flex-wrap gap-2">
      <button name="mode" value="save" className="btn btn-red">{draft.id ? "Save automation" : "Create automation"}</button>
      <button name="mode" value="dry" className="btn btn-soft">Dry run</button>
    </div>
  </ActForm>;
}
