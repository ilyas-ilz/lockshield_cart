import Link from "@/components/link";
import type { Filter } from "mongodb";
import { CONV_STATUS, CONV_WORD, PRIORITIES, effectiveStatus, isUnread, tagKey, windowLeftMs, type ConvStatus, type Priority } from "@/core/crm-plus";
import { clampPage, one, pageHref, parsePaging } from "@/core/paging";
import { Avatar, Bar, Chip, Filters, Fold, Note, Pad, Pager, Panel, Reach, Tabs, Top, Wait, when, type Tone } from "@/components/admin/ui";
import { SearchForm } from "@/components/admin/search-form";
import { ModernSelect } from "@/components/admin/modern-select";
import type { Conversation } from "@/server/crm-types";
import { conversations, messages } from "@/server/repos/conversations";
import { like, mine, names } from "@/server/repos/crm";
import { has } from "@/core/access";
import { pageRole, type Staff } from "@/server/staff";
import { getSettings } from "@/server/cached";
import { waReady } from "@/server/whatsapp/client";
import { Refresh } from "@/components/admin/refresh";
export const metadata = { title: "WhatsApp chats" };
const STATUS_TONE: Record<ConvStatus, Tone> = { open: "b", pending: "a", resolved: "g", snoozed: "n" };
const PRIORITY_TONE: Record<Priority, Tone> = { low: "n", normal: "n", high: "a", urgent: "r" };
const cap = (x: string) => x[0]!.toUpperCase() + x.slice(1);
const labelCls = "flex min-w-0 flex-col gap-1.5 text-[.9375rem] font-medium";
const windowLabel = (c: Pick<Conversation, "lastInboundAt">, now = new Date()) => {
  const left = windowLeftMs(c.lastInboundAt, now);
  if (!left) return "only a template can be sent";
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return `you can answer freely for ${h ? `${h} h ${m} min` : `${m} min`}`;
};
/** Legacy chats have no status field, so each filter also matches what effectiveStatus() would say. */
function statusWhere(status: ConvStatus | "", now: Date): Filter<Conversation> {
  if (status === "open") return { $or: [{ status: "open" }, { status: { $exists: false }, waitingSince: { $ne: null } }, { status: "snoozed", snoozedUntil: { $lte: now } }] };
  if (status === "pending") return { $or: [{ status: "pending" }, { status: { $exists: false }, waitingSince: null }] };
  if (status === "resolved") return { status: "resolved" };
  if (status === "snoozed") return { status: "snoozed", snoozedUntil: { $gt: now } };
  return {};
}
type Row = { key: string; href: string; name: string; text: string; phone: string; ownerId: string | null; chat: boolean; at: Date; conv: Conversation | null; since: Date | null };
export default async function Inbox({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s: Staff = await pageRole("hr", "sales", "orders"), p = one(await searchParams), now = new Date();
  const q = (p.q ?? "").trim().slice(0, 80), tag = tagKey(p.tag ?? ""), status = (CONV_STATUS as readonly string[]).includes(p.status ?? "") ? (p.status as ConvStatus) : "", priority = (PRIORITIES as readonly string[]).includes(p.priority ?? "") ? (p.priority as Priority) : "";
  /* Old ?show= links keep working: waiting/mine/free/all map onto the new filters. */
  const owner = s.own ? "mine" : p.owner ?? (p.show === "mine" ? "mine" : p.show === "free" ? "free" : "");
  const waitingOnly = p.waiting === "1" || (!p.waiting && !p.status && !q && !tag && !priority && p.unread !== "1" && p.show !== "all");
  const unreadOnly = p.unread === "1";
  const { page: asked, per } = parsePaging(p);
  const [who, set] = await Promise.all([names(), getSettings()]);
  const ownerWhere: Filter<Conversation> = s.own ? { ownerId: s.id } : owner === "mine" ? { ownerId: s.id } : owner === "free" ? { ownerId: null } : owner ? { ownerId: owner } : {};
  /* Message-text search goes through the messages collection, then back to chats.
     Internal notes are staff-only and never match. Own-only still applies on the chat query. */
  let searchWhere: Filter<Conversation> = {};
  if (q) {
    const rx = like(q), digits = q.replace(/\D/g, "");
    const hits = await messages().find({ internal: { $ne: true }, text: rx }, { projection: { conversationId: 1 } }).sort({ at: -1 }).limit(500).toArray();
    searchWhere = { $or: [{ name: rx }, ...(digits.length >= 4 ? [{ phone: new RegExp(digits.replace(/^0/, "")) }] : []), ...(tagKey(q) ? [{ tags: tagKey(q) }] : []), { _id: { $in: [...new Map(hits.map((h) => [String(h.conversationId), h.conversationId])).values()] } }] };
  }
  const baseParts: Filter<Conversation>[] = [mine(s), ownerWhere, ...(tag ? [{ tags: tag }] : []), ...(priority === "normal" ? [{ $or: [{ priority: "normal" as const }, { priority: { $exists: false } }] }] : priority ? [{ priority }] : []), ...(q ? [searchWhere] : [])];
  const base: Filter<Conversation> = baseParts.length ? { $and: baseParts } : {};
  const unreadWhere: Filter<Conversation> = { lastInboundAt: { $ne: null }, $expr: { $gt: ["$lastInboundAt", { $ifNull: ["$lastReadAt", new Date(0)] }] } };
  /* Tab counts in one pass over the base filter: six countDocuments would each re-run
     the name/message search regex over every chat. */
  const countFacet = (where: Filter<Conversation>) => [{ $match: where }, { $count: "n" }];
  const [facet] = await conversations().aggregate<Record<string, { n: number }[]>>([{ $match: base as any }, { $facet: { waiting: countFacet({ waitingSince: { $ne: null } }), unread: countFacet(unreadWhere), ...Object.fromEntries(CONV_STATUS.map((st) => [st, countFacet(statusWhere(st, now))])) } }]).toArray();
  const facetCount = (k: string) => facet?.[k]?.[0]?.n ?? 0;
  const waitingCount = facetCount("waiting"), unreadCount = facetCount("unread");
  const counts = Object.fromEntries(CONV_STATUS.map((st) => [st, facetCount(st)])) as Record<ConvStatus, number>;
  /* Conversations only, in every view. Website enquiries and checkout leads are deals,
     not chats: they live in Enquiries. So the
     Waiting tab, this list's total and the menu badge all count the same chats. */
  const where: Filter<Conversation> = { ...base, ...statusWhere(status, now), ...(waitingOnly && { waitingSince: { $ne: null } }), ...(unreadOnly && unreadWhere) };
  const total = await conversations().countDocuments(where), kept = clampPage(asked, total, per), page = kept.page, pages = kept.pages;
  const found = await conversations().find(where, { projection: { name: 1, lastText: 1, phone: 1, ownerId: 1, updatedAt: 1, waitingSince: 1, status: 1, snoozedUntil: 1, lastInboundAt: 1, lastReadAt: 1, priority: 1, tags: 1 } }).sort(waitingOnly ? { waitingSince: 1, _id: 1 } : { updatedAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray();
  const rows: Row[] = found.map((c) => ({ key: String(c._id), href: `/admin/inbox/${c._id}/`, name: c.name, text: c.lastText, phone: c.phone, ownerId: c.ownerId, chat: true, at: c.updatedAt, since: c.waitingSince, conv: c }));
  const params: Record<string, string | undefined> = { show: p.show === "all" ? "all" : undefined, q: q || undefined, status: status || undefined, priority: priority || undefined, tag: tag || undefined, owner: !s.own && owner ? owner : undefined, waiting: waitingOnly ? "1" : undefined, unread: unreadOnly ? "1" : undefined, per: per !== 25 ? String(per) : undefined };
  const h = (o: Record<string, string | undefined>) => pageHref("/admin/inbox/", params, o);
  const ready = waReady();
  const ownerLabel = owner === "mine" ? "Mine" : owner === "free" ? "No owner" : owner ? who[owner] ?? "Owner" : "";
  const tabs = [
    { l: "Waiting", href: h({ show: undefined, waiting: "1", status: undefined, unread: undefined, page: undefined }), on: waitingOnly && !status && !unreadOnly, n: waitingCount },
    { l: "Unread", href: h({ show: undefined, unread: "1", waiting: undefined, status: undefined, page: undefined }), on: unreadOnly, n: unreadCount },
    ...CONV_STATUS.map((st) => ({ l: CONV_WORD[st], href: h({ show: undefined, status: st, waiting: undefined, unread: undefined, page: undefined }), on: status === st, n: counts[st] })),
    { l: "All chats", href: h({ show: "all", status: undefined, waiting: undefined, unread: undefined, page: undefined }), on: !waitingOnly && !status && !unreadOnly },
  ];
  const more = [priority, tag, !s.own && owner].filter(Boolean).length, filtered = !!(q || status || unreadOnly || more), canLead = has(s.roles, ["hr", "sales"]);
  return <>{!q && <Refresh every={15} />}
    <Top title="WhatsApp chats" sub={waitingCount ? `${waitingCount.toLocaleString("en-US")} ${waitingCount === 1 ? "customer is" : "customers are"} waiting for an answer.` : "Every chat has an answer."}>{canLead && <Link href="/admin/leads/?waiting=1" className="btn btn-soft">Website enquiries waiting</Link>}</Top>
    {!ready && <Note><strong className="font-semibold">WhatsApp is not connected yet, so no chats arrive here.</strong> Website enquiries and orders still arrive as usual, and the WhatsApp buttons open your phone app.{s.roles.includes("admin") && <> <Link href="/admin/settings/#connections" className="font-semibold underline">Set up WhatsApp</Link></>}</Note>}
    <Bar tabs={<Tabs label="Show" items={tabs} />}><SearchForm action="/admin/inbox/" q={q} label="Name, phone, message or tag" hidden={{ show: "all", waiting: waitingOnly ? "1" : undefined, unread: unreadOnly ? "1" : undefined, status: status || undefined, priority: priority || undefined, tag: tag || undefined, owner: !s.own && owner ? owner : undefined, per: per !== 25 ? String(per) : undefined }} /></Bar>
    <Filters clear="/admin/inbox/?waiting=1" items={[q && { l: `Search “${q}”`, href: h({ q: undefined, page: undefined }) }, priority && { l: `${cap(priority)} priority`, href: h({ priority: undefined, page: undefined }) }, tag && { l: `Tag: ${tag}`, href: h({ tag: undefined, page: undefined }) }, !s.own && owner && { l: `Owner: ${ownerLabel}`, href: h({ owner: undefined, page: undefined }) }]} />
    <div className="flex flex-col gap-3"><Panel>{rows.length ? <ul>{rows.map((r, i) => {
      const c = r.conv, st = c ? effectiveStatus(c, now) : null, unread = c ? isUnread(c) : false;
      return <li key={r.key} className={`relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 hover:bg-[#f5f7f8] ${i ? "border-t border-line" : ""}`}>
        <span className="relative shrink-0"><Avatar name={r.name} size={42} />{unread && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-[#0b63b8]" />}</span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3"><Link href={r.href} className={`min-w-0 max-w-full truncate after:absolute after:inset-0 hover:underline ${unread ? "font-bold" : "font-semibold"}`}>{r.name}</Link>{unread && <span className="sr-only">Unread</span>}{st && <span className="max-sm:hidden"><Chip t={CONV_WORD[st]} k={STATUS_TONE[st]} /></span>}{c?.priority && c.priority !== "normal" && <Chip t={`${cap(c.priority)} priority`} k={PRIORITY_TONE[c.priority]} />}</p>
          <p className={`truncate ${unread ? "font-medium" : "text-mut"}`}>{r.text || "No message yet"}</p>
          <p className="truncate text-sm text-mut">{[r.ownerId ? who[r.ownerId] : "No owner", c && windowLabel(c, now), c?.status === "snoozed" && c.snoozedUntil && `put off until ${when(c.snoozedUntil)}`, c?.tags?.length && `tags ${c.tags.join(", ")}`].filter(Boolean).join(", ")}</p>
        </div>
        <span className="flex min-w-0 items-center justify-end gap-3">{r.since ? <Wait since={r.since} limit={set.replyMinutes} /> : <span className="text-sm whitespace-nowrap text-mut">{when(r.at)}</span>}<span className="relative z-10 shrink-0 max-lg:hidden"><Reach phone={r.phone} name={r.name} staff={s.name} /></span></span>
      </li>;
    })}</ul> : <div className="px-4 py-6"><h2 className="text-[1.0625rem] font-semibold">{!ready ? "No chats yet" : filtered ? "No chat matches" : waitingOnly ? "Nobody is waiting" : "No chats yet"}</h2>
      <p className="mt-0.5 text-mut">{!ready ? "Customer chats appear here once WhatsApp is connected." : filtered ? "Try other words, or take a filter off." : waitingOnly ? "Well done. Every customer has an answer." : "When a customer writes to you on WhatsApp, the chat appears here."}</p>
      {ready && !filtered && waitingOnly && <Link href="/admin/inbox/?show=all" className="btn btn-soft mt-3">See all chats</Link>}</div>}</Panel>
    <Fold title="More filters" now={more ? `${more} on` : `By priority, tag${s.own ? "" : " or owner"}`}><Pad className="!pt-3"><form method="get" action="/admin/inbox/" className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]"><input type="hidden" name="show" value="all" />{q && <input type="hidden" name="q" value={q} />}{waitingOnly && <input type="hidden" name="waiting" value="1" />}{unreadOnly && <input type="hidden" name="unread" value="1" />}{per !== 25 && <input type="hidden" name="per" value={per} />}
      <div className={labelCls}>State<ModernSelect name="status" defaultValue={status} ariaLabel="State" placeholder="Any state" buttonClassName="w-full" options={[{ value: "", label: "Any state" }, ...CONV_STATUS.map((st) => ({ value: st, label: CONV_WORD[st] }))]} /></div>
      <div className={labelCls}>Priority<ModernSelect name="priority" defaultValue={priority} ariaLabel="Priority" placeholder="Any priority" buttonClassName="w-full" options={[{ value: "", label: "Any priority" }, ...PRIORITIES.map((pr) => ({ value: pr, label: cap(pr) }))]} /></div>
      <label className={labelCls}>Tag<input name="tag" defaultValue={tag} placeholder="vip" className="input" /></label>
      {!s.own && <div className={labelCls}>Owner<ModernSelect name="owner" defaultValue={owner} ariaLabel="Owner" placeholder="Anyone" buttonClassName="w-full" options={[{ value: "", label: "Anyone" }, { value: "mine", label: "Mine", hint: "You look after them" }, { value: "free", label: "No owner" }, ...Object.entries(who).map(([id, name]) => ({ value: id, label: name }))]} /></div>}
      <button className="btn btn-tint">Show</button></form></Pad></Fold></div>
    <Pager page={page} pages={pages} total={total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></>;
}
