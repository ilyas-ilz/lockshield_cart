import Link from "next/link";
import { ActButton } from "@/components/admin/act";
import { AutomationForm, type AutomationDraft } from "@/components/admin/crm-automation";
import { Chip, Empty, Pad, Pager, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { pageHref, parsePaging } from "@/core/paging";
import { deleteAutomationAction, toggleAutomationAction } from "@/server/actions/crm-automation";
import { getAutomation, listAutomations, listRuns } from "@/server/repos/automations";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Automations" };
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const TRIGGER_WORDS: Record<string, string> = { "inbound-keyword": "Keyword on WhatsApp", "new-contact": "New contact", "new-lead": "New lead", "no-reply": "Chat waiting too long", "lead-stage": "Lead stage change", "order-status": "Order status change" };
export default async function AutomationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr");
  const sp = await searchParams, one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const { page, per } = parsePaging({ page: one("page"), per: one("per") });
  const editing = one("edit") ? await getAutomation(one("edit")) : null;
  const [rules, runs, staff] = await Promise.all([listAutomations(), listRuns(page, per), listStaff()]);
  const draft: AutomationDraft = editing
    ? { id: String(editing._id), name: editing.name, enabled: editing.enabled, trigger: editing.trigger, keyword: editing.keyword, noReplyMinutes: editing.noReplyMinutes, stage: editing.stage, orderStatus: editing.orderStatus, conditions: editing.conditions, actions: editing.actions }
    : { id: null, name: "", enabled: true, trigger: "inbound-keyword", keyword: "", noReplyMinutes: 30, stage: "", orderStatus: "", conditions: { tag: "", source: "", stage: "" }, actions: [{ kind: "note", value: "" }] };
  return <div>
    <Top title="Automations" sub="Rules that act when something happens: assign, tag, remind, reply inside the 24-hour window, send an approved template to opted-in customers, or call a signed webhook. Every run is recorded below." />
    <Panel title={editing ? `Edit: ${editing.name}` : "New automation"} className="mb-3 shadow-[0_16px_40px_-24px_rgb(15_16_19/.35)]"><Pad>
      <AutomationForm draft={draft} staff={staff.filter((s) => s.roles.some((r) => ["sales", "hr", "admin"].includes(r)))} />
      {editing && <p className="mt-3"><Link href="/admin/automations/" className="press inline-flex min-h-11 items-center rounded-full bg-soft px-4 font-semibold underline underline-offset-3 hover:bg-[#e2e4e9] focus-visible:outline-2 focus-visible:outline-offset-2">Cancel editing</Link></p>}
    </Pad></Panel>
    <Panel title="All automations" className="mb-3"><Pad>
      {rules.length ? <Table cols={[{ h: "Automation" }, { h: "When" }, { h: "Actions" }, { h: "Runs", r: true }, { h: "Last run" }, { h: "" }]}
        rows={rules.map((r) => ({ key: String(r._id), cells: [
          <span key="a"><RowLink href={`/admin/automations/?edit=${r._id}`} sub={r.trigger === "inbound-keyword" ? `Keyword: ${r.keyword}` : r.trigger === "no-reply" ? `After ${r.noReplyMinutes} min waiting` : r.stage || r.orderStatus || ""}>{r.name}</RowLink> <Chip t={r.enabled ? "On" : "Off"} k={r.enabled ? "g" : "n"} /></span>,
          TRIGGER_WORDS[r.trigger] ?? r.trigger,
          r.actions.map((a) => cap(a.kind.replace(/-/g, " ")) + (a.waitMinutes ? ` (+${a.waitMinutes}m)` : "")).join(", "),
          r.runs, r.lastRunAt ? when(r.lastRunAt) : "Never",
          <span key="b" className="flex flex-wrap gap-1.5">
            <ActButton action={toggleAutomationAction.bind(null, String(r._id), !r.enabled)} className="btn btn-soft" ask={r.enabled ? { title: `Switch off "${r.name}"?`, text: "Waited actions that have not run yet will be cancelled.", yes: "Switch off" } : undefined}>{r.enabled ? "Switch off" : "Switch on"}</ActButton>
            <ActButton action={deleteAutomationAction.bind(null, String(r._id))} className="btn border border-red/50 bg-redt font-semibold whitespace-nowrap text-bad hover:bg-[#f8d7d7]" ask={{ title: `Delete "${r.name}"?`, text: "Run history stays. Waited actions will be cancelled.", yes: "Delete", danger: true }}>Delete</ActButton>
          </span>,
        ] }))} /> : <Empty>No automations yet. Build the first one above — try the dry run before switching it on.</Empty>}
    </Pad></Panel>
    <Panel title="Run history"><Pad>
      {runs.items.length ? <>
        <Table cols={[{ h: "Automation" }, { h: "Status" }, { h: "What happened" }, { h: "When" }]}
          rows={runs.items.map((r) => ({ key: String(r._id), cells: [r.ruleName, <Chip key="s" t={cap(r.status)} k={r.status === "done" ? "g" : r.status === "failed" ? "r" : r.status === "scheduled" ? "a" : "n"} />, r.detail, r.status === "scheduled" && r.runAt ? `Runs ${when(r.runAt)}` : when(r.at)] }))} />
        <Pager page={runs.page} pages={runs.pages} total={runs.total} per={runs.per} href={(n) => pageHref("/admin/automations/", { per: one("per") || undefined }, { page: n > 1 ? String(n) : undefined })} perHref={(n) => pageHref("/admin/automations/", {}, { per: String(n) })} />
      </> : <Empty>No runs yet. When a rule fires, it will be recorded here.</Empty>}
    </Pad></Panel>
  </div>;
}
