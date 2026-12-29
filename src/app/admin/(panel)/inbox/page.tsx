import Link from "next/link";
import { CheckCheck, ChevronRight, CircleDot, Clock, Hourglass, Inbox as InboxIcon, Mail, MessageCircle, Moon, Search, Settings2, Tag, X } from "lucide-react";
import type { Filter } from "mongodb";
import { CONV_STATUS, PRIORITIES, effectiveStatus, isUnread, tagKey, windowLeftMs, type ConvStatus, type Priority } from "@/core/crm-plus";
import { clampPage, pageHref, parsePaging } from "@/core/paging";
import { Avatar, Chip, Pager, Panel, Reach, Top, Wait, when, type Tone } from "@/components/admin/ui";
import { ModernSelect } from "@/components/admin/modern-select";
import { InboxSearch, MoreFilters } from "@/components/admin/crm-inbox";
import type { Conversation } from "@/server/crm-types";
import { conversations, messages } from "@/server/repos/conversations";
import { like, mine, names } from "@/server/repos/crm";
import { has } from "@/core/access";
import { pageRole, type Staff } from "@/server/staff";
import { getSettings } from "@/server/cached";
import { waReady } from "@/server/whatsapp/client";
import { Refresh } from "@/components/admin/refresh";
export const metadata = { title: "WhatsApp conversations" };
type Params = { show?: string; q?: string; status?: string; priority?: string; tag?: string; owner?: string; waiting?: string; unread?: string; page?: string; per?: string };
const STATUS_TONE: Record<ConvStatus, Tone> = { open: "r", pending: "a", resolved: "g", snoozed: "b" };
const PRIORITY_TONE: Record<Priority, Tone> = { low: "n", normal: "n", high: "a", urgent: "r" };
const cap = (x: string) => x[0]!.toUpperCase() + x.slice(1);
const STATUS_ICON = { open: CircleDot, pending: Hourglass, resolved: CheckCheck, snoozed: Moon } as const;
const labelCls = "flex min-w-0 flex-col gap-1 text-[.8125rem] font-semibold text-mut";
const windowLabel = (c: Pick<Conversation, "lastInboundAt">, now = new Date()) => {
  const left = windowLeftMs(c.lastInboundAt, now);
  if (!left) return "24h window closed";
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return h ? `${h}h ${m}m of free reply left` : `${m}m of free reply left`;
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
export default async function Inbox({ searchParams }: { searchParams: Promise<Params> }) {
  const s: Staff = await pageRole("hr", "sales", "orders"), p = await searchParams, now = new Date();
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
     not chats: they live in Pipeline, and unassigned ones on the Lead desk. So the
     Waiting tab, this list's total and the menu badge all count the same chats. */
  const where: Filter<Conversation> = { ...base, ...statusWhere(status, now), ...(waitingOnly && { waitingSince: { $ne: null } }), ...(unreadOnly && unreadWhere) };
  const total = await conversations().countDocuments(where), kept = clampPage(asked, total, per), page = kept.page, pages = kept.pages;
  const found = await conversations().find(where, { projection: { name: 1, lastText: 1, phone: 1, ownerId: 1, updatedAt: 1, waitingSince: 1, status: 1, snoozedUntil: 1, lastInboundAt: 1, lastReadAt: 1, priority: 1, tags: 1 } }).sort(waitingOnly ? { waitingSince: 1, _id: 1 } : { updatedAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray();
  const rows: Row[] = found.map((c) => ({ key: String(c._id), href: `/admin/inbox/${c._id}/`, name: c.name, text: c.lastText, phone: c.phone, ownerId: c.ownerId, chat: true, at: c.updatedAt, since: c.waitingSince, conv: c }));
  const params: Record<string, string | undefined> = { show: p.show === "all" ? "all" : undefined, q: q || undefined, status: status || undefined, priority: priority || undefined, tag: tag || undefined, owner: !s.own && owner ? owner : undefined, waiting: waitingOnly ? "1" : undefined, unread: unreadOnly ? "1" : undefined, per: per !== 25 ? String(per) : undefined };
  const h = (o: Record<string, string | undefined>) => pageHref("/admin/inbox/", params, o);
  const ready = waReady();
  const ownerLabel = owner === "mine" ? "Mine" : owner === "free" ? "No owner" : owner ? who[owner] ?? "Owner" : "";
  const active: { label: string; href: string }[] = [
    ...(q ? [{ label: `“${q}”`, href: h({ q: undefined, page: undefined }) }] : []), /* Status also lives in the tabs — no duplicate chip. */
    ...(priority ? [{ label: `Priority: ${cap(priority)}`, href: h({ priority: undefined, page: undefined }) }] : []),
    ...(tag ? [{ label: `Tag: ${tag}`, href: h({ tag: undefined, page: undefined }) }] : []),
    ...(!s.own && owner ? [{ label: `Owner: ${ownerLabel}`, href: h({ owner: undefined, page: undefined }) }] : []), /* Waiting/Unread live in the tabs only — no duplicate chips. */
  ];
  const tabs = [
    { l: "Waiting", Icon: Clock, href: h({ show: undefined, waiting: "1", status: undefined, unread: undefined, page: undefined }), on: waitingOnly && !status && !unreadOnly, n: waitingCount },
    { l: "Unread", Icon: Mail, href: h({ show: undefined, unread: "1", waiting: undefined, status: undefined, page: undefined }), on: unreadOnly, n: unreadCount },
    ...CONV_STATUS.map((st) => ({ l: cap(st), Icon: STATUS_ICON[st], href: h({ show: undefined, status: st, waiting: undefined, unread: undefined, page: undefined }), on: status === st, n: counts[st] })),
    { l: "All chats", Icon: InboxIcon, href: h({ show: "all", status: undefined, waiting: undefined, unread: undefined, page: undefined }), on: !waitingOnly && !status && !unreadOnly, n: undefined as number | undefined },
  ];
  const filtered = !!(q || status || priority || tag || unreadOnly || owner);
  return <><Refresh every={15} />
    <Top title="WhatsApp conversations" sub={<><strong>{waitingCount.toLocaleString("en-US")} {waitingCount === 1 ? "chat" : "chats"} waiting for a reply</strong> · {unreadCount.toLocaleString("en-US")} unread · {total.toLocaleString("en-US")} in this view{filtered ? " (counts follow your filters)" : ""}. Conversations only — website enquiries and orders are deals, in {has(s.roles, ["hr", "sales"]) ? <Link href="/admin/leads/?waiting=1" className="font-semibold underline underline-offset-3">Pipeline</Link> : "Pipeline"}{has(s.roles, ["hr"]) ? <> and unassigned ones on the <Link href="/admin/lead-desk/" className="font-semibold underline underline-offset-3">Lead desk</Link></> : null}.</>} />
    {!ready && <div className="pop mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-[#f3ddab] bg-warnt px-3.5 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/70 text-warn"><MessageCircle size={17} aria-hidden /></span>
      <p className="min-w-52 flex-1 text-sm"><strong>WhatsApp Business is not connected yet, so there are no chats here.</strong> <span className="text-mut">That does not mean no enquiries: website leads still arrive in Pipeline{has(s.roles, ["hr"]) ? " and on the Lead desk" : ""}, and website orders in Orders. WhatsApp buttons open your phone app.</span></p>
      {s.roles.includes("admin") && <Link href="/admin/settings/" className="btn btn-soft shrink-0 bg-white"><Settings2 size={15} aria-hidden />Set up WhatsApp</Link>}
    </div>}
    <section aria-label="Search and filter chats" className="mb-3 rounded-card border border-line bg-white p-3 shadow-[0_1px_2px_rgb(15_16_19/.04),0_16px_36px_-28px_rgb(15_16_19/.45)]">
      <nav aria-label="Show" className="no-bar flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-full bg-soft p-1">
        {tabs.map(({ l, Icon, href, on, n }) => <Link key={l} href={href} aria-current={on ? "true" : undefined} className={`press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap transition-colors ${on ? "bg-white font-semibold shadow-[0_2px_10px_-2px_rgb(15_16_19/.25)]" : "font-medium text-mut hover:text-ink"}`}>
          <Icon size={15} aria-hidden className={on ? "text-red" : ""} />{l}
          {n !== undefined && <span className={`rounded-full px-1.5 py-px text-xs font-bold tabular-nums ${on ? "bg-redt text-deep" : "bg-grey text-mut"}`}>{n.toLocaleString("en-US")}</span>}
        </Link>)}
      </nav>
      <form method="get" action="/admin/inbox/" className="mt-2.5 flex flex-col gap-2.5" aria-label="Search and filter chats"><input type="hidden" name="show" value="all" />
        {/* Waiting/Unread are chosen in the tabs above; carry the choice through search. */}
        {waitingOnly && <input type="hidden" name="waiting" value="1" />}
        {unreadOnly && <input type="hidden" name="unread" value="1" />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1"><InboxSearch defaultValue={q} /></div>
          <div className="flex shrink-0 gap-2 max-sm:[&>*]:flex-1">
            <button className="btn btn-red"><Search size={16} aria-hidden />Search</button>
            {active.length > 0 && <Link href="/admin/inbox/?waiting=1" className="btn btn-soft">Clear all</Link>}
          </div>
        </div>
        <MoreFilters active={[status, priority, tag, !s.own && owner].filter(Boolean).length}>
          <div className={`grid grid-cols-1 items-end gap-2.5 min-[480px]:grid-cols-2 ${s.own ? "xl:grid-cols-3" : "xl:grid-cols-[1fr_1fr_1fr_1.15fr]"}`}>
            <div className={labelCls}>Status<ModernSelect name="status" defaultValue={status} ariaLabel="Status" className="normal-case tracking-normal" placeholder="Any status" options={[{ value: "", label: "Any status" }, ...CONV_STATUS.map((st) => ({ value: st, label: cap(st) }))]} /></div>
            <div className={labelCls}>Priority<ModernSelect name="priority" defaultValue={priority} ariaLabel="Priority" className="normal-case tracking-normal" placeholder="Any priority" options={[{ value: "", label: "Any priority" }, ...PRIORITIES.map((pr) => ({ value: pr, label: cap(pr) }))]} /></div>
            <label className={labelCls}>Tag<span className="relative block"><Tag size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-mut" /><input name="tag" defaultValue={tag} placeholder="vip" className="input !rounded-full pl-9 font-normal normal-case" /></span></label>
            {!s.own && <div className={labelCls}>Owner<ModernSelect name="owner" defaultValue={owner} ariaLabel="Owner" className="normal-case tracking-normal" placeholder="Anyone" options={[{ value: "", label: "Anyone" }, { value: "mine", label: "Mine", hint: "Assigned to you" }, { value: "free", label: "No owner", hint: "Not assigned yet" }, ...Object.entries(who).map(([id, name]) => ({ value: id, label: name }))]} /></div>}
          </div>
        </MoreFilters>
        {per !== 25 && <input type="hidden" name="per" value={per} />}
        {active.length > 0 && <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="text-[.8125rem] font-semibold text-mut">Filters</span>
          <ul aria-label="Active filters" className="flex flex-wrap items-center gap-1.5">
            {active.map((a) => <li key={a.label}><Link href={a.href} aria-label={`Remove filter ${a.label}`} className="press inline-flex min-h-8 items-center gap-1 rounded-full bg-bluet py-1 pr-2 pl-3 text-[.8125rem] font-semibold text-blue hover:bg-sky">{a.label}<X size={13} aria-hidden /></Link></li>)}
          </ul>
        </div>}
      </form>
    </section>
    <Panel className="shadow-[0_1px_2px_rgb(15_16_19/.04),0_16px_36px_-28px_rgb(15_16_19/.45)]">{rows.length ? <ul className="divide-y divide-line">{rows.map((r) => {
      const c = r.conv, st = c ? effectiveStatus(c, now) : null, unread = c ? isUnread(c) : false;
      return <li key={r.key} className="group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 transition-colors hover:bg-soft/70 sm:px-4.5">
        {(unread || r.since) && <span aria-hidden className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${unread ? "bg-blue" : "bg-red"}`} />}
        <span className="relative shrink-0"><Avatar name={r.name} size={42} />{unread && <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-blue" />}</span>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-1.5"><Link href={r.href} title={r.name} className={`min-w-0 max-w-full truncate after:absolute after:inset-0 ${unread ? "font-bold" : "font-semibold"}`}>{r.name}</Link>
            {unread && <Chip t="Unread" k="b" />}{st && <Chip t={cap(st)} k={STATUS_TONE[st]} />}
            {c?.priority && c.priority !== "normal" && <Chip t={`${cap(c.priority)} priority`} k={PRIORITY_TONE[c.priority]} />}
            {(c?.tags ?? []).map((t) => <Chip key={t} t={`#${t}`} />)}</p>
          <p title={r.text || undefined} className={`truncate max-lg:text-sm ${unread ? "font-medium" : "text-mut"}`}>{r.text || "No message yet"}</p>
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs break-words text-mut"><span className="inline-flex items-center gap-1"><MessageCircle size={12} aria-hidden />WhatsApp chat</span><span aria-hidden>·</span><span>{r.ownerId ? who[r.ownerId] : "No owner"}</span>{c && <><span aria-hidden>·</span><span>{windowLabel(c, now)}</span></>}{c?.status === "snoozed" && c.snoozedUntil && <><span aria-hidden>·</span><span>Snoozed until {when(c.snoozedUntil)}</span></>}</p>
        </div>
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">{r.since ? <span className="shrink-0" title="How long this chat has waited"><Wait since={r.since} limit={set.replyMinutes} /></span> : <span className="text-sm whitespace-nowrap text-mut">{when(r.at)}</span>}<span className="relative z-10 shrink-0 max-lg:hidden"><Reach phone={r.phone} name={r.name} staff={s.name} /></span><ChevronRight size={17} aria-hidden className="shrink-0 text-mut transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" /></span>
      </li>;
    })}</ul> : <div className="pop flex flex-col items-center px-5 py-7 text-center sm:py-8">
      <span className={`grid size-13 place-items-center rounded-full ${!ready ? "bg-warnt text-warn" : "bg-greent text-green"}`}>{!ready ? <MessageCircle size={24} aria-hidden /> : filtered ? <Search size={24} aria-hidden /> : <CheckCheck size={24} aria-hidden />}</span>
      <h2 className="mt-3 text-base font-semibold tracking-tight">{!ready ? "No chats to show yet" : filtered ? "No chats match these filters" : waitingOnly ? "All caught up" : "No chats yet"}</h2>
      <p className="mt-1 max-w-md text-sm text-mut">{!ready ? "Once WhatsApp Business is connected, customer chats will appear here." : filtered ? "Try a different search, or remove a filter or two." : waitingOnly ? "Nobody is waiting for a reply right now." : "When a customer messages you on WhatsApp, the conversation will appear here."}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">{ready && filtered ? <Link href="/admin/inbox/?waiting=1" className="btn btn-soft"><X size={15} aria-hidden />Clear filters</Link>
        : ready && waitingOnly ? <Link href="/admin/inbox/?show=all" className="btn btn-soft"><InboxIcon size={15} aria-hidden />View all chats</Link> : null}
        {has(s.roles, ["hr", "sales"]) && <Link href="/admin/leads/?waiting=1" className="btn btn-soft">Website enquiries in Pipeline</Link>}
        {has(s.roles, ["hr"]) && <Link href="/admin/lead-desk/" className="btn btn-soft">Unassigned on Lead desk</Link>}</div>
    </div>}</Panel>
    <Pager page={page} pages={pages} total={total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></>;
}
