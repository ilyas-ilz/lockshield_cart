import Link from "next/link";
import { BroadcastForm } from "@/components/admin/crm-broadcast";
import { Chip, Empty, Pad, Pager, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { normalizeTags, type WaCategory } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { pageHref, parsePaging } from "@/core/paging";
import { audiencePreview, listBroadcasts } from "@/server/repos/broadcasts";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
import { templates, waReady } from "@/server/whatsapp/client";
export const metadata = { title: "Broadcasts" };
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const STATUS: Record<string, "n" | "g" | "a" | "r" | "b"> = { draft: "n", scheduled: "a", sending: "b", sent: "g", cancelled: "n", failed: "r" };
export default async function BroadcastsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr");
  const sp = await searchParams, one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const { page, per } = parsePaging({ page: one("page"), per: one("per") });
  const category = (["marketing", "utility", "authentication", "service"].includes(one("category")) ? one("category") : "marketing") as WaCategory;
  const initial = { tags: normalizeTags(one("tags")).join(", "), emirate: one("emirate"), owner: one("owner") || "any", category };
  const segment = { tags: normalizeTags(initial.tags), emirate: initial.emirate, ownerId: initial.owner === "any" ? "" : initial.owner === "none" ? null : initial.owner };
  const [list, tpl, staff, preview] = await Promise.all([listBroadcasts(page, per), templates(), listStaff(), audiencePreview(segment, category)]);
  const params = { tags: one("tags") || undefined, emirate: one("emirate") || undefined, owner: one("owner") || undefined, category: one("category") || undefined, per: one("per") || undefined };
  return <div>
    <Top title="Broadcasts" sub="WhatsApp template messages to customers who opted in. Nobody else gets one — unknown consent and STOP are left out, and consent is checked again at send time." />
    {!waReady() && <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-bluet px-4 py-3 shadow-sm"><p className="min-w-0 font-medium text-blue"><strong>Deferred — owner decision.</strong> Meta WhatsApp is not connected yet, so broadcasts cannot send or schedule. This is a planned pause, not a failure.</p><Link href="/admin/settings/#connections" className="btn btn-soft shrink-0">Connect later in Settings</Link></div>}
    <Panel title="New broadcast" className="mb-3 shadow-[0_16px_40px_-24px_rgb(15_16_19/.35)]"><Pad>
      <div id="new"><BroadcastForm waReady={waReady()} templates={tpl} staff={staff.filter((s) => s.roles.some((r) => ["sales", "hr", "admin"].includes(r)))} initial={initial} preview={{ inSegment: preview.inSegment, optedIn: preview.optedIn, excluded: preview.excluded, sample: preview.sample.map((c) => ({ name: c.name, company: c.company, emirate: c.emirate })) }} /></div>
    </Pad></Panel>
    <Panel title="All broadcasts"><Pad>
      {list.items.length ? <>
        <Table cols={[{ h: "Broadcast" }, { h: "Status" }, { h: "Audience", r: true }, { h: "Sent", r: true }, { h: "Delivered", r: true }, { h: "Read", r: true }, { h: "Failed / skipped", r: true }, { h: "Estimate", r: true }, { h: "When" }]}
          rows={list.items.map((b) => ({ key: String(b._id), cells: [
            <RowLink key="a" href={`/admin/broadcasts/${b._id}/`} sub={`${cap(b.templateName)} · ${cap(b.category)}`}>{b.name}</RowLink>,
            <Chip key="s" t={cap(b.status)} k={STATUS[b.status]} />, b.total, b.sent, b.delivered, b.read, `${b.failed} / ${b.skipped}`, aed(b.estimateFils),
            b.status === "scheduled" && b.scheduledAt ? `Scheduled ${when(b.scheduledAt)}` : when(b.startedAt ?? b.createdAt),
          ] }))} />
        <Pager page={list.page} pages={list.pages} total={list.total} per={list.per} href={(n) => pageHref("/admin/broadcasts/", params, { page: n > 1 ? String(n) : undefined })} perHref={(n) => pageHref("/admin/broadcasts/", params, { per: String(n), page: undefined })} />
      </> : <Empty>{waReady() ? "No broadcasts yet. Create the first one above." : "No broadcasts yet."}</Empty>}
      <p className="mt-3 text-sm text-mut">Costs are estimates from UAE template rates. Meta bills the real category and country, so the final charge can differ.</p>
    </Pad></Panel>
  </div>;
}
