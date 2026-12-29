import Link from "next/link";
import { notFound } from "next/navigation";
import { ActButton } from "@/components/admin/act";
import { Chip, Empty, KV, Pad, Pager, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { aed } from "@/core/money";
import { pageHref, parsePaging } from "@/core/paging";
import { cancelBroadcastAction, sendBroadcastAction } from "@/server/actions/crm-broadcast";
import { getBroadcast, listRecipients, rollupBroadcast } from "@/server/repos/broadcasts";
import { listStaff } from "@/server/repos/people";
import { waReady } from "@/server/whatsapp/client";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Broadcast" };
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const STATUS: Record<string, "n" | "g" | "a" | "r" | "b"> = { draft: "n", scheduled: "a", sending: "b", sent: "g", cancelled: "n", failed: "r", queued: "a", sent2: "b", delivered: "g", read: "g", skipped: "n" };
export default async function BroadcastPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr");
  const { id } = await params, sp = await searchParams, one = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const found = await getBroadcast(id); if (!found) notFound();
  await rollupBroadcast(found._id, found.status === "cancelled" || found.status === "failed" || found.status === "sent");
  const b = (await getBroadcast(id))!;
  const { page, per } = parsePaging({ page: one("page"), per: one("per") });
  const [recipients, staff] = await Promise.all([listRecipients(b._id, page, per), listStaff(true)]);
  const ownerName = b.segment.ownerId === "" ? "Any owner" : b.segment.ownerId === null ? "No owner" : staff.find((s) => s.id === b.segment.ownerId)?.name ?? "Owner";
  const tiles: [string, number][] = [["Audience (opted in)", b.total], ["Sent", b.sent], ["Delivered", b.delivered], ["Read", b.read], ["Failed", b.failed], ["Skipped / cancelled", b.skipped]];
  return <div>
    <Top title={b.name} sub={<>{cap(b.templateName)} ({b.language.toUpperCase()}) · {cap(b.category)} · <Chip t={cap(b.status)} k={STATUS[b.status]} /></>}>
      {(b.status === "draft" || b.status === "scheduled") && <ActButton disabled={!waReady()} label={waReady() ? undefined : "Send now — paused, Meta WhatsApp deferred by owner decision"} action={sendBroadcastAction.bind(null, id)} className={waReady() ? "btn btn-wa" : "btn cursor-not-allowed border border-line bg-soft text-mut"} ask={{ title: `Send to ${b.total} opted-in customers now?`, text: `Estimated cost ${aed(b.estimateFils)} (estimate only). Consent is rechecked for every person at send time.`, yes: "Send now" }}>Send now</ActButton>}
      {(b.status === "draft" || b.status === "scheduled" || b.status === "sending") && <ActButton action={cancelBroadcastAction.bind(null, id)} className="btn btn-soft" ask={{ title: "Cancel this broadcast?", text: "Only messages not sent yet are cancelled. Messages already sent stay sent.", yes: "Cancel broadcast", danger: true }}>Cancel unsent</ActButton>}
      <Link href="/admin/broadcasts/" className="btn btn-soft">All broadcasts</Link>
    </Top>
    {!waReady() && (b.status === "draft" || b.status === "scheduled") && <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-bluet px-4 py-3"><p className="font-medium text-blue"><strong>Deferred — owner decision.</strong> Sending is paused until Meta WhatsApp is connected; this draft is kept for later.</p><Link href="/admin/settings/#connections" className="btn btn-soft shrink-0">Connect later in Settings</Link></div>}
    <section aria-label="Results" className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map(([l, v]) => <div key={l} className="dash-card p-4 shadow-sm transition-shadow hover:shadow-[0_14px_32px_-20px_rgb(15_16_19/.4)]"><span className="block text-[.8125rem] text-mut">{l}</span><strong className="text-[1.45rem] leading-tight">{v.toLocaleString("en-US")}</strong></div>)}
    </section>
    <Panel title="Details" className="mb-3"><Pad>
      <KV items={[
        ["Estimated cost", `${aed(b.estimateFils)} (estimate only — Meta bills the real category and country)`],
        ["Template blanks", b.vars.join(" · ") || "None"],
        ["Audience", [b.segment.tags.length ? `Tags: ${b.segment.tags.join(", ")}` : "No tag filter", b.segment.emirate || "All emirates", ownerName].join(" · ")],
        ["Created by", `${b.by}, ${when(b.createdAt)}`],
        ["Scheduled for", b.scheduledAt ? when(b.scheduledAt) : ""],
        ["Started", b.startedAt ? when(b.startedAt) : ""],
        ["Finished", b.finishedAt ? when(b.finishedAt) : ""],
      ]} />
      {b.status === "sending" && <p className="mt-3 text-sm text-mut">Sending in small batches (about 20 every 15 minutes) so WhatsApp limits are respected. Delivered/read ticks update as Meta reports them.</p>}
    </Pad></Panel>
    <Panel title="Recipients"><Pad>
      {recipients.items.length ? <>
        <Table cols={[{ h: "Customer" }, { h: "Phone" }, { h: "Status" }, { h: "When" }, { h: "Note" }]}
          rows={recipients.items.map((r) => ({ key: String(r._id), cells: [
            <RowLink key="a" href={`/admin/customers/${r.customerId}/`} sub={r.company}>{r.customerName}</RowLink>,
            r.phone, <Chip key="s" t={cap(r.status)} k={STATUS[r.status] ?? "n"} />, r.at ? when(r.at) : "—", r.error ?? "",
          ] }))} />
        <Pager page={recipients.page} pages={recipients.pages} total={recipients.total} per={recipients.per} href={(n) => pageHref(`/admin/broadcasts/${id}/`, { per: one("per") || undefined }, { page: n > 1 ? String(n) : undefined })} perHref={(n) => pageHref(`/admin/broadcasts/${id}/`, {}, { per: String(n) })} />
      </> : <Empty>No recipients queued yet. They appear here when sending starts, one row per opted-in customer.</Empty>}
    </Pad></Panel>
  </div>;
}
