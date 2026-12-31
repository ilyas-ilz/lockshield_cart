import Link from "@/components/link";
import { ActButton } from "@/components/admin/act";
import { AutomationForm, type AutomationDraft } from "@/components/admin/crm-automation";
import { Chip, Fold, Pad, Pager, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { ACTION_WORD, TRIGGER_WORD } from "@/core/crm-plus";
import { one, pageHref, parsePaging } from "@/core/paging";
import { deleteAutomationAction, toggleAutomationAction } from "@/server/actions/crm-automation";
import { getAutomation, listAutomations, listRuns } from "@/server/repos/automations";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
import { plainTemplate, templates } from "@/server/whatsapp/client";
export const metadata = { title: "Automatic actions" };
const RUN = { running: ["Running", "b"], done: ["Done", "g"], failed: ["Failed", "r"], scheduled: ["Waiting", "a"], skipped: ["Left out", "n"], cancelled: ["Cancelled", "n"] } as Record<string, [string, "n" | "g" | "a" | "r" | "b"]>;
export default async function AutomationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr");
  const p = one(await searchParams), { page, per } = parsePaging(p), h = (o: Record<string, string | undefined>) => pageHref("/admin/automations/", { per: per !== 25 ? String(per) : undefined }, o);
  const [editing, rules, runs, staff, tpl] = await Promise.all([p.edit ? getAutomation(p.edit) : null, listAutomations(), listRuns(page, per), listStaff(), templates()]);
  const draft: AutomationDraft = editing
    ? { id: String(editing._id), name: editing.name, enabled: editing.enabled, trigger: editing.trigger, keyword: editing.keyword, noReplyMinutes: editing.noReplyMinutes, stage: editing.stage, orderStatus: editing.orderStatus, conditions: editing.conditions, actions: editing.actions }
    : { id: null, name: "", enabled: true, trigger: "inbound-keyword", keyword: "", noReplyMinutes: 30, stage: "", orderStatus: "", conditions: { tag: "", source: "", stage: "" }, actions: [{ kind: "note", value: "" }] };
  return <><Top title="Automatic actions" sub="Work the system does by itself, such as giving a new enquiry to a colleague or answering a price question.">{editing && <Link href="/admin/automations/" className="btn btn-soft">Stop editing</Link>}</Top>
    <div className="flex flex-col gap-3">
      <Fold key={draft.id ?? "new"} id="edit" title={editing ? `Change “${editing.name}”` : "New automatic action"} now={editing ? undefined : "Choose what starts it and what it does"} open={!!editing}><Pad className="!pt-4"><AutomationForm draft={draft} templates={tpl.filter(plainTemplate).map(({ name, vars }) => ({ name, vars }))} staff={staff.filter((s) => s.roles.some((r) => ["sales", "hr", "admin"].includes(r))).map(({ id, name }) => ({ id, name }))} /></Pad></Fold>
      <Panel title="Your automatic actions"><Table empty="None yet. Open “New automatic action” above to make the first one." cols={[{ h: "Name" }, { h: "State", side: true }, { h: "Starts when", bare: true }, { h: "Does", bare: true }, { h: "Times run", r: true }, { h: "Last run" }, { h: "" }]}
        rows={rules.map((r) => ({ key: String(r._id), cells: [
          <RowLink key="a" href={`/admin/automations/?edit=${r._id}`} sub={r.trigger === "inbound-keyword" ? `Word: ${r.keyword}` : r.trigger === "no-reply" ? `After ${r.noReplyMinutes} minutes` : r.stage || r.orderStatus || undefined}>{r.name}</RowLink>, <Chip key="s" t={r.enabled ? "On" : "Off"} k={r.enabled ? "g" : "n"} />,
          TRIGGER_WORD[r.trigger] ?? r.trigger, r.actions.map((a) => ACTION_WORD[a.kind] + (a.waitMinutes ? ` after ${a.waitMinutes} min` : "")).join(", "), r.runs, r.lastRunAt ? when(r.lastRunAt) : "Never",
          <span key="b" className="wrap-r flex flex-wrap gap-1.5 md:justify-end">
            <ActButton action={toggleAutomationAction.bind(null, String(r._id), !r.enabled)} className="btn btn-soft !min-h-10" ask={r.enabled ? { title: `Switch off “${r.name}”?`, text: "Steps that still wait to run are cancelled.", yes: "Switch off" } : undefined}>{r.enabled ? "Switch off" : "Switch on"}</ActButton>
            <ActButton action={deleteAutomationAction.bind(null, String(r._id))} className="btn btn-soft !min-h-10 !text-bad" ask={{ title: `Delete “${r.name}”?`, text: "It stops working and steps that wait are cancelled. The list of past runs stays.", yes: "Delete", danger: true }}>Delete</ActButton></span>] }))} /></Panel>
      <Panel title="What they did"><Table empty="Nothing yet. Every time an automatic action runs, it is listed here." cols={[{ h: "Name" }, { h: "Result", side: true }, { h: "What happened", bare: true }, { h: "When", r: true, bare: true }]}
        rows={runs.items.map((r) => { const [t, k] = RUN[r.status] ?? [r.status, "n"]; return { key: String(r._id), cells: [r.ruleName, <Chip key="s" t={t} k={k} />, r.detail, r.status === "scheduled" && r.runAt ? `Runs ${when(r.runAt)}` : when(r.at)] }; })} /></Panel></div>
    {runs.total > 0 && <Pager page={runs.page} pages={runs.pages} total={runs.total} per={runs.per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} />}</>;
}
