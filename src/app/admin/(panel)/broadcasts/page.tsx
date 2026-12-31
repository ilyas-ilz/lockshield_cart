import { randomUUID } from "node:crypto";
import Link from "@/components/link";
import { BroadcastForm } from "@/components/admin/crm-broadcast";
import { Chip, Fold, Note, Pad, Pager, Panel, RowLink, Table, Top, when, type Tone } from "@/components/admin/ui";
import { BROADCAST_WORD, normalizeTags, type WaCategory } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { one, pageHref, parsePaging } from "@/core/paging";
import { audiencePreview, listBroadcasts } from "@/server/repos/broadcasts";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
import { plainTemplate, templates, waReady } from "@/server/whatsapp/client";
export const metadata = { title: "Group messages" };
const TONE: Record<string, Tone> = { draft: "n", scheduled: "a", sending: "b", sent: "g", cancelled: "n", failed: "r" };
export default async function BroadcastsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole("hr"), p = one(await searchParams), { page, per } = parsePaging(p), ready = waReady();
  const category = (["marketing", "utility", "authentication", "service"].includes(p.category ?? "") ? p.category : "marketing") as WaCategory;
  const initial = { tags: normalizeTags(p.tags ?? "").join(", "), emirate: p.emirate ?? "", owner: p.owner || "any", category };
  const segment = { tags: normalizeTags(initial.tags), emirate: initial.emirate, ownerId: initial.owner === "any" ? "" : initial.owner === "none" ? null : initial.owner };
  const [list, tpl, staff, preview] = await Promise.all([listBroadcasts(page, per), templates(), listStaff(), audiencePreview(segment, category)]);
  const plain = tpl.filter(plainTemplate).map(({ name, language, body, vars, category: c }) => ({ name, language, body, vars, category: c })), params = { tags: p.tags, emirate: p.emirate, owner: p.owner, category: p.category, per: per !== 25 ? String(per) : undefined };
  return <><Top title="Group messages" sub="One WhatsApp message to many customers. Only customers who agreed to offers get it." />
    {!ready && <Note><strong className="font-semibold">WhatsApp is not connected yet, so nothing can be sent.</strong> {s.roles.includes("admin") ? <Link href="/admin/settings/#connections" className="font-semibold underline">Set up WhatsApp</Link> : "An admin can connect it in Settings."}</Note>}
    <div className="flex flex-col gap-3">
      <Fold id="new" title="Write a group message" now={`${preview.optedIn.toLocaleString("en-US")} ${preview.optedIn === 1 ? "customer agrees" : "customers agree"} to offers`} open={!!(p.tags || p.emirate || p.owner) || (ready && !list.total)}><Pad className="!pt-4"><BroadcastForm formKey={randomUUID()} waReady={ready} templates={plain} staff={staff.filter((x) => x.roles.some((r) => ["sales", "hr", "admin"].includes(r))).map(({ id, name }) => ({ id, name }))} initial={initial} preview={{ inSegment: preview.inSegment, optedIn: preview.optedIn, excluded: preview.excluded, sample: preview.sample.map((c) => ({ name: c.name, company: c.company, emirate: c.emirate })) }} /></Pad></Fold>
      <Panel title="All group messages"><Table empty="No group messages yet. Write the first one above." cols={[{ h: "Message" }, { h: "Status", side: true }, { h: "People", r: true }, { h: "Sent", r: true }, { h: "Delivered", r: true }, { h: "Read", r: true }, { h: "Not sent", r: true }, { h: "Cost, about", r: true }, { h: "When", r: true, bare: true }]}
        rows={list.items.map((b) => ({ key: String(b._id), cells: [
          <RowLink key="a" href={`/admin/broadcasts/${b._id}/`} sub={b.templateName.replace(/[_-]+/g, " ")}>{b.name}</RowLink>, <Chip key="s" t={BROADCAST_WORD[b.status] ?? b.status} k={TONE[b.status]} />, b.total, b.sent, b.delivered, b.read, b.failed + b.skipped, aed(b.estimateFils),
          b.status === "scheduled" && b.scheduledAt ? `Goes ${when(b.scheduledAt)}` : when(b.startedAt ?? b.createdAt)] }))} /></Panel></div>
    {list.total > 0 && <><Pager page={list.page} pages={list.pages} total={list.total} per={list.per} href={(n) => pageHref("/admin/broadcasts/", params, { page: n > 1 ? String(n) : undefined })} perHref={(n) => pageHref("/admin/broadcasts/", params, { per: n !== 25 ? String(n) : undefined, page: undefined })} /><p className="mt-2 text-sm text-mut">Costs follow WhatsApp’s UAE prices. The bill from Meta can differ a little.</p></>}</>;
}
