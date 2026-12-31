import { notFound } from "next/navigation";
import { ActButton } from "@/components/admin/act";
import { Chip, KV, Note, Pad, Pager, Panel, RowLink, Table, Top, Two, when, type Tone } from "@/components/admin/ui";
import { BROADCAST_WORD } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { one, pageHref, parsePaging } from "@/core/paging";
import { showPhone } from "@/core/whatsapp-link";
import { cancelBroadcastAction, sendBroadcastAction } from "@/server/actions/crm-broadcast";
import { getBroadcast, listRecipients, rollupBroadcast } from "@/server/repos/broadcasts";
import { listStaff } from "@/server/repos/people";
import { waReady } from "@/server/whatsapp/client";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Group message" };
const TONE: Record<string, Tone> = { draft: "n", scheduled: "a", sending: "b", sent: "g", cancelled: "n", failed: "r", queued: "a", delivered: "g", read: "g", skipped: "n" }, word = (s: string) => BROADCAST_WORD[s] ?? s;
export default async function BroadcastPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr");
  const { id } = await params, { page, per } = parsePaging(one(await searchParams)), found = await getBroadcast(id); if (!found) notFound();
  await rollupBroadcast(found._id, found.status === "cancelled" || found.status === "failed" || found.status === "sent");
  const b = (await getBroadcast(id))!, ready = waReady(), waiting = b.status === "draft" || b.status === "scheduled";
  const [recipients, staff] = await Promise.all([listRecipients(b._id, page, per), listStaff(true)]);
  const owner = b.segment.ownerId === "" ? "any owner" : b.segment.ownerId === null ? "no owner" : `owner ${staff.find((s) => s.id === b.segment.ownerId)?.name ?? "removed"}`, h = (o: Record<string, string | undefined>) => pageHref(`/admin/broadcasts/${id}/`, { per: per !== 25 ? String(per) : undefined }, o);
  const tiles: [string, number][] = [["Agreed to offers", b.total], ["Sent", b.sent], ["Delivered", b.delivered], ["Read", b.read], ["Failed", b.failed], ["Left out or cancelled", b.skipped]];
  return <><Top title={b.name} sub={<Chip t={word(b.status)} k={TONE[b.status]} />}>
      {(waiting || b.status === "sending") && <ActButton action={cancelBroadcastAction.bind(null, id)} className="btn btn-soft" ask={{ title: "Cancel this group message?", text: "Messages that have not gone out are cancelled. Messages already sent stay sent.", yes: "Cancel it", danger: true }}>Cancel</ActButton>}
      {waiting && ready && <ActButton action={sendBroadcastAction.bind(null, id)} className="btn btn-wa" ask={{ title: `Send to ${b.total} ${b.total === 1 ? "customer" : "customers"} now?`, text: `This costs about ${aed(b.estimateFils)}. Everyone is checked again, and only people who agree to offers get it.`, yes: "Send now" }}>Send now</ActButton>}</Top>
    {waiting && !ready && <Note>WhatsApp is not connected yet, so this cannot be sent. It is kept for later.</Note>}
    {b.status === "sending" && <Note k="b">Messages go out in small groups, about 20 every 15 minutes, as WhatsApp asks. You can close this page.</Note>}
    <section aria-label="Results" className="cells mb-3">{tiles.map(([l, v]) => <div key={l} className="px-4 py-3"><span className="block text-sm text-mut">{l}</span><strong className="text-[1.375rem] leading-tight font-semibold tabular-nums">{v.toLocaleString("en-US")}</strong></div>)}</section>
    <Two side={<Panel title="Details"><Pad><KV items={[
        ["Text", b.templateName.replace(/[_-]+/g, " ")], ["Filled in", b.vars.join(", ")], ["Language", b.language.toUpperCase()], ["Kind", b.category[0]!.toUpperCase() + b.category.slice(1)],
        ["For", [b.segment.tags.length ? `tags ${b.segment.tags.join(", ")}` : "everyone", b.segment.emirate || "all emirates", owner].join(", ")], ["Cost, about", aed(b.estimateFils)],
        ["Written by", `${b.by}, ${when(b.createdAt)}`], ["Planned for", when(b.scheduledAt)], ["Started", when(b.startedAt)], ["Finished", when(b.finishedAt)]]} /></Pad></Panel>}>
      <Panel title="Who got it"><Table empty="Nobody yet. Customers appear here one by one when sending starts." cols={[{ h: "Customer" }, { h: "Status", side: true }, { h: "Phone", bare: true }, { h: "Note", bare: true }, { h: "When", r: true, bare: true }]}
        rows={recipients.items.map((r) => ({ key: String(r._id), cells: [<RowLink key="a" href={`/admin/customers/${r.customerId}/`} sub={r.company}>{r.customerName}</RowLink>, <Chip key="s" t={word(r.status)} k={TONE[r.status] ?? "n"} />, showPhone(r.phone), r.error ?? "", when(r.at)] }))} /></Panel></Two>
    {recipients.total > 0 && <Pager page={recipients.page} pages={recipients.pages} total={recipients.total} per={recipients.per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} />}</>;
}
