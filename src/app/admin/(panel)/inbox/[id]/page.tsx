import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeft, Check, CheckCheck, ChevronDown, CircleAlert, ClipboardList, Clock, FileText, ImagePlus, LayoutTemplate, MessageCircle, Package, Receipt, Send, ShoppingBag, StickyNote, Zap, type LucideIcon } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { MarkReadOnOpen } from "@/components/admin/crm-inbox";
import { OwnerSelect, StageBar } from "@/components/admin/lead-bits";
import { Refresh, ToEnd } from "@/components/admin/refresh";
import { TemplateForm } from "@/components/admin/template-form";
import { Avatar, Chip, KV, More, Pad, Panel, when, Who, type Tone } from "@/components/admin/ui";
import { ModernSelect } from "@/components/admin/modern-select";
import { has } from "@/core/access";
import { canReplyFreely } from "@/core/conversation";
import { CONV_STATUS, PRIORITIES, effectiveStatus, isUnread, windowLeftMs, type ConvStatus, type Priority } from "@/core/crm-plus";
import { wait } from "@/core/crm";
import { aed } from "@/core/money";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { chatDone, chatReply } from "@/server/actions/crm";
import { assignChat, chatNote, createLeadFromChat, createTaskFromChat, deleteQuickReply, saveQuickReply, sendChatMedia, sendChatProduct, sendChatQuote, setChatFollowUp, setChatPriority, setChatStatus, setChatTags, snoozeChat, useQuickReply } from "@/server/actions/crm-inbox";
import { products } from "@/server/repos/catalog";
import { conversations, messages, quickReplies } from "@/server/repos/conversations";
import { mine, safeId } from "@/server/repos/crm";
import { orders } from "@/server/repos/orders";
import { customers, leads, listStaff } from "@/server/repos/people";
import { quotes } from "@/server/repos/quotes";
import { pageRole } from "@/server/staff";
import { templates, waReady } from "@/server/whatsapp/client";
export const metadata = { title: "WhatsApp conversation" };
const TICK = { received: null, sending: Clock, sent: Check, delivered: CheckCheck, read: CheckCheck, failed: CircleAlert } as const;
const STATUS_TONE: Record<ConvStatus, Tone> = { open: "r", pending: "a", resolved: "g", snoozed: "b" };
const PRIORITY_TONE: Record<Priority, Tone> = { low: "n", normal: "n", high: "a", urgent: "r" };
const cap = (x: string) => x[0]!.toUpperCase() + x.slice(1);
const labelCls = "flex flex-col gap-1.5 text-[.8125rem] font-semibold tracking-wide text-mut uppercase";
const panelCls = "shadow-[0_1px_2px_rgb(15_16_19/.04),0_16px_36px_-28px_rgb(15_16_19/.45)]";
/** One collapsible composer tool: icon, title, chevron that turns when open. */
const Tool = ({ Icon, title, hint, children }: { Icon: LucideIcon; title: string; hint?: string; children: ReactNode }) => <details className="group overflow-hidden rounded-2xl border border-line bg-white transition-colors open:border-field/60 hover:border-field/60">
  <summary className="flex min-h-12 cursor-pointer items-center gap-2.5 px-3.5 py-2.5 font-semibold select-none">
    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-soft text-mut transition-colors group-open:bg-greent group-open:text-green"><Icon size={16} aria-hidden /></span>
    <span className="min-w-0 flex-1 truncate">{title}{hint && <span className="block truncate text-[.8125rem] font-normal text-mut">{hint}</span>}</span>
    <ChevronDown size={16} aria-hidden className="shrink-0 text-mut transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
  </summary>
  <div className="border-t border-line px-3.5 py-3">{children}</div>
</details>;
const windowText = (lastInboundAt: Date | null, now: Date) => {
  const left = windowLeftMs(lastInboundAt, now);
  if (!left) return "The customer last wrote more than 24 hours ago, so WhatsApp allows only approved templates.";
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return `Free reply possible for another ${h ? `${h}h ` : ""}${m}m.`;
};
export default async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole("hr", "sales", "orders"), _id = safeId((await params).id), c = _id && (await conversations().findOne({ _id }));
  if (!c || (s.own && c.ownerId !== s.id)) notFound();
  const id = String(c._id), now = new Date(), free = canReplyFreely(c, now), ready = waReady(), st = effectiveStatus(c, now);
  const [list, lead, customer, everyone, tpl, left, recentOrders, recentQuotes, replies, productHints] = await Promise.all([
    messages().find({ conversationId: c._id }).sort({ at: -1 }).limit(200).toArray(),
    leads().findOne({ customerId: c.customerId }, { sort: { createdAt: -1 } }),
    customers().findOne({ _id: c.customerId }),
    listStaff(true),
    ready ? templates() : [],
    conversations().find({ ...mine(s) }, { projection: { name: 1, lastText: 1, updatedAt: 1, waitingSince: 1, status: 1, snoozedUntil: 1, lastInboundAt: 1, lastReadAt: 1 } }).sort({ updatedAt: -1 }).limit(30).toArray(),
    orders().find({ customerId: c.customerId }, { projection: { no: 1, status: 1, totals: 1, handlerId: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(3).toArray(),
    quotes().find({ customerId: c.customerId }, { projection: { no: 1, status: 1, totals: 1, validUntil: 1 } }).sort({ updatedAt: -1 }).limit(3).toArray(),
    quickReplies().find({}).sort({ title: 1 }).limit(50).toArray(),
    products().find({ hidden: false }, { projection: { slug: 1, name: 1, sku: 1 } }).sort({ sort: 1, _id: 1 }).limit(50).toArray(),
  ]);
  list.reverse();
  const who = Object.fromEntries(everyone.map((x) => [x.id, x.name])) as Record<string, string>, allStaff = everyone.filter((x) => x.active), staff = allStaff.filter((x) => x.roles.some((r) => r === "sales" || r === "hr" || r === "admin"));
  const optedOut = customer?.consent?.whatsapp === "opted-out";
  const canLead = has(s.roles, ["hr", "sales"]), canAssign = has(s.roles, ["hr"]), canManageReplies = has(s.roles, ["hr"]);
  const sendableQuotes = recentQuotes.filter((q) => q.status === "Sent" || q.status === "Accepted");
  return <><Refresh every={10} /><MarkReadOnOpen id={id} />
  <div className="grid items-start gap-3 xl:grid-cols-[16rem_minmax(0,1fr)_21rem]">
    {/* Left pane: compact chat list, desktop only. Phones use the inbox list and Back. */}
    <nav aria-label="Chats" className={`max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-card border border-line bg-white max-xl:hidden ${panelCls}`}>
      <p className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-white/95 px-4 pt-3.5 pb-2.5 font-semibold backdrop-blur"><MessageCircle size={17} aria-hidden className="text-green" />Recent WhatsApp chats<span className="text-xs font-normal text-mut">latest {left.length} shown</span></p>
      <ul className="divide-y divide-line">{left.map((x) => { const on = String(x._id) === id, un = isUnread(x); return <li key={String(x._id)}><Link href={`/admin/inbox/${x._id}/`} aria-current={on ? "page" : undefined} className={`relative flex gap-2.5 px-3.5 py-3 transition-colors hover:bg-soft/70 ${on ? "bg-bluet/60" : ""}`}>
        {on && <span aria-hidden className="absolute inset-y-2.5 left-0 w-1 rounded-r-full bg-blue" />}
        <span className="relative shrink-0"><Avatar name={x.name} size={38} />{un && <span aria-label="Unread" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-blue" />}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5"><span className={`min-w-0 flex-1 truncate ${un ? "font-bold" : "font-medium"}`}>{x.name}</span>{x.waitingSince && <Chip t={wait(x.waitingSince)} k="r" />}</span>
          <span className={`block truncate text-sm ${un ? "font-medium" : "text-mut"}`}>{x.lastText || "No message yet"}</span>
          <span className="block text-xs text-mut">{cap(effectiveStatus(x, now))} · {when(x.updatedAt)}</span>
        </span>
      </Link></li>; })}</ul>
    </nav>

    {/* Centre pane: the conversation */}
    <section className={`flex h-[calc(100dvh-9.5rem)] min-h-105 flex-col overflow-hidden rounded-card border border-line bg-white lg:h-[calc(100dvh-7rem)] ${panelCls}`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Link href="/admin/inbox/" aria-label="Back to WhatsApp chats" title="Back to WhatsApp chats"  className="press grid size-11 shrink-0 place-items-center rounded-full bg-soft hover:bg-grey"><ArrowLeft size={19} aria-hidden /></Link>
        <Avatar name={c.name} size={42} />
        <div className="min-w-0 flex-1"><h1 className="truncate text-lg leading-tight font-semibold tracking-tight">{c.name}</h1><a href={`tel:${c.phone}`} className="text-sm text-mut hover:text-ink hover:underline">{showPhone(c.phone)}</a></div>
        <Chip t={cap(st)} k={STATUS_TONE[st]} />
        {c.priority && c.priority !== "normal" && <Chip t={`${cap(c.priority)} priority`} k={PRIORITY_TONE[c.priority]} />}
        {(c.tags ?? []).map((t) => <Chip key={t} t={`#${t}`} />)}
        {c.waitingSince && <Chip t={`Waiting ${wait(c.waitingSince)}`} k="r" />}
      </header>
      {optedOut && <p className="mx-4 mb-2 rounded-card bg-redt px-4 py-3 font-medium text-bad">This customer replied STOP. Do not message them until they reply START.</p>}
      <div className="flex-1 overflow-y-auto bg-[linear-gradient(180deg,#eef0ef,#e7ece9)] p-4" tabIndex={0} aria-label="Messages">
        <ol className="flex flex-col gap-2">{list.map((m) => {
          const T = TICK[m.status];
          if (m.internal) return <li key={String(m._id)} className="pop max-w-[85%] self-center rounded-2xl border-2 border-dashed border-warn/70 bg-warnt px-4 py-2.5 shadow-sm lg:max-w-[70%]">
            <p className="text-xs font-bold tracking-wide text-warn uppercase">Internal note — staff only, not sent</p>
            <p className="break-words whitespace-pre-line">{m.text}</p>
            <p className="mt-0.5 text-xs text-mut">{when(m.at)}{m.by && `, ${m.by}`}</p></li>;
          return <li key={String(m._id)} className={`pop max-w-[85%] rounded-2xl px-4 py-2.5 shadow-[0_1px_3px_rgb(15_16_19/.12)] lg:max-w-[70%] ${m.direction === "out" ? "self-end rounded-br-md bg-[#d6f1e0]" : "self-start rounded-bl-md bg-white"}`}>
            {m.mediaKey && (/\.(jpg|jpeg|png|webp)$/.test(m.mediaKey)
              ? <a href={`/admin/file/?message=${m._id}`} target="_blank"><img src={`/admin/file/?message=${m._id}`} alt={m.mediaName ?? "Photo in this chat"} className="mb-1.5 max-h-72 rounded-xl transition-transform duration-200 hover:scale-[1.01] motion-reduce:transition-none" /></a>
              : <a href={`/admin/file/?message=${m._id}`} className="btn btn-soft mb-1.5"><FileText size={17} aria-hidden />Open {m.mediaName ?? m.kind}</a>)}
            {m.text ? <p className="break-words whitespace-pre-line">{m.text}</p> : !m.mediaKey && <p className="text-mut">[{m.kind}, open WhatsApp to see it]</p>}
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-mut">{when(m.at)}{m.by && `, ${m.by}`}
              {m.templateName && <Chip t={`Template: ${m.templateName}`} />}{m.broadcastId && <Chip t="Broadcast" k="b" />}{m.automationId && <Chip t="Automation" k="b" />}
              {T && <T size={14} aria-label={m.status} className={m.status === "failed" ? "text-bad" : m.status === "read" ? "text-blue" : ""} />}</p>
            {m.error && <p className="text-sm font-medium text-bad">{m.error}</p>}
          </li>;
        })}</ol><ToEnd n={list.length} />
      </div>
      <footer className="max-h-[55%] overflow-y-auto border-t border-line bg-white p-3.5 pb-[max(.9rem,env(safe-area-inset-bottom))]">
        {!ready ? <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-warnt px-4 py-3"><MessageCircle size={19} aria-hidden className="shrink-0 text-warn" /><p className="min-w-48 flex-1 text-[.9375rem]"><strong>WhatsApp is not connected yet</strong> <span className="text-mut">— replies cannot be sent from here.</span></p><a href={waLink(c.phone)} target="_blank" rel="noopener" className="btn btn-wa"><Send size={16} aria-hidden />Reply on my phone</a></div>
        : optedOut ? <p className="rounded-2xl bg-redt px-4 py-3 font-medium text-bad">Sending is blocked while this customer is opted out.</p>
        : free ? <ActForm action={chatReply.bind(null, id)} reset className="flex items-end gap-2"><textarea name="text" rows={2} aria-label="Write a reply" placeholder={`Reply to ${c.name}…`} maxLength={4000} className="input flex-1 resize-none !rounded-3xl !bg-soft px-4.5 focus:!bg-white" /><button aria-label="Send" className="btn btn-wa min-h-13 shrink-0 px-4.5 shadow-[0_10px_24px_-12px_rgb(10_107_71/.8)]"><Send size={19} aria-hidden /><span className="max-sm:hidden">Send</span></button></ActForm>
        : <TemplateForm id={id} list={tpl} />}
        <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-[.8125rem] font-medium text-mut"><Clock size={13} aria-hidden />{windowText(c.lastInboundAt, now)}</p>

        <div className="mt-3 flex flex-col gap-2">
          <Tool Icon={StickyNote} title="Internal note" hint="Staff only — never sent to the customer">
            <ActForm action={chatNote.bind(null, id)} reset className="flex flex-col gap-2"><textarea name="text" rows={2} maxLength={4000} aria-label="Internal note" placeholder="Staff only — the customer never sees this" className="input resize-none" /><button className="btn btn-soft self-start">Save note</button></ActForm></Tool>

          <Tool Icon={Zap} title="Quick replies" hint="One tap sends a saved answer">
            <div className="flex flex-col gap-2">
              {replies.filter((r) => r.active).map((r) => <ActButton key={String(r._id)} action={useQuickReply.bind(null, id)} data={{ quickReplyId: String(r._id) }} disabled={!ready || !free || optedOut} className="btn btn-soft !min-h-12 justify-between text-left hover:bg-grey" label={`Send quick reply ${r.title}`}><span className="truncate">{r.title}</span>{r.shortcut && <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-mut">/{r.shortcut}</span>}</ActButton>)}
              {!replies.some((r) => r.active) && <p className="text-mut">No quick replies yet.{canManageReplies ? " Add the first one below." : " Ask HR or an admin to add some."}</p>}
              {!free && <p className="text-sm text-mut">Quick replies need the 24-hour window. Use a template instead.</p>}
              {canManageReplies && <>
                <ActForm action={saveQuickReply} reset className="flex flex-col gap-2 border-t border-line pt-3">
                  <p className="flex items-center gap-1.5 font-semibold"><Zap size={15} aria-hidden className="text-green" />New quick reply</p>
                  <input name="title" required maxLength={80} placeholder="Title, e.g. Price list" aria-label="Quick reply title" className="input" />
                  <textarea name="text" required rows={3} maxLength={2000} placeholder="Hello {{name}} from {{company}}, this is {{staff}}…" aria-label="Quick reply text" className="input resize-none" />
                  <input name="shortcut" maxLength={40} placeholder="Shortcut (optional)" aria-label="Quick reply shortcut" className="input" />
                  <p className="text-sm text-mut">Blanks you can use: {"{{name}} {{company}} {{phone}} {{staff}}"}</p>
                  <button className="btn btn-soft self-start">Add quick reply</button>
                </ActForm>
                {replies.map((r) => <details key={String(r._id)} className="group/edit rounded-2xl bg-soft/70 p-3"><summary className="flex min-h-9 cursor-pointer items-center gap-2 font-medium"><Zap size={14} aria-hidden className="shrink-0 text-mut" /><span className="min-w-0 flex-1 truncate">Edit: {r.title}{r.active ? "" : " (off)"}</span><ChevronDown size={15} aria-hidden className="shrink-0 text-mut transition-transform duration-200 group-open/edit:rotate-180 motion-reduce:transition-none" /></summary>
                  <ActForm action={saveQuickReply} className="mt-2.5 flex flex-col gap-2">
                    <input type="hidden" name="id" value={String(r._id)} />
                    <input name="title" required maxLength={80} defaultValue={r.title} aria-label="Quick reply title" className="input" />
                    <textarea name="text" required rows={3} maxLength={2000} defaultValue={r.text} aria-label="Quick reply text" className="input resize-none" />
                    <input name="shortcut" maxLength={40} defaultValue={r.shortcut} aria-label="Quick reply shortcut" className="input" />
                    <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium"><input type="checkbox" name="active" value="off" defaultChecked={!r.active} className="check" /> Turn this reply off</label>
                    <button className="btn btn-soft self-start">Save</button>
                  </ActForm>
                  <ActButton action={deleteQuickReply.bind(null, String(r._id))} className="btn btn-soft mt-2" ask={{ title: "Delete this quick reply?", text: "Staff will no longer be able to send it.", yes: "Delete", no: "Keep it" }}>Delete</ActButton>
                </details>)}
              </>}
            </div></Tool>

          <Tool Icon={ImagePlus} title="Send a photo or PDF" hint="JPG, PNG, WebP or PDF">
            <ActForm action={sendChatMedia.bind(null, id)} reset className="flex flex-col gap-2">
              <input name="file" type="file" required accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" aria-label="Photo or PDF" className="input file:mr-3 file:rounded-full file:border-0 file:bg-soft file:px-3.5 file:py-1.5 file:font-semibold" />
              <input name="caption" maxLength={1024} placeholder="Caption (optional)" aria-label="Caption" className="input" />
              <p className="text-sm text-mut">JPG, PNG or WebP up to 5 MB, PDF up to 15 MB. Needs the 24-hour window.</p>
              <button className="btn btn-wa self-start" disabled={!ready || !free || optedOut}><Send size={16} aria-hidden />Send file</button>
            </ActForm></Tool>

          <Tool Icon={Package} title="Send a product" hint="Photo, price incl. VAT, stock and shop link">
            <ActForm action={sendChatProduct.bind(null, id)} reset className="flex flex-col gap-2">
              <label className={labelCls}>Product<input name="product" required list="inbox-products" placeholder="Product name, SKU, slug or id" aria-label="Product" className="input font-normal normal-case" /></label>
              <datalist id="inbox-products">{productHints.map((x) => <option key={x._id} value={x.slug}>{x.name}{x.sku ? ` · ${x.sku}` : ""}</option>)}</datalist>
              <p className="text-sm text-mut">Sends the photo when there is one, with price incl. VAT, stock and the shop link. Needs the 24-hour window.</p>
              <button className="btn btn-wa self-start" disabled={!ready || !free || optedOut}><Send size={16} aria-hidden />Send product</button>
            </ActForm></Tool>

          <Tool Icon={Receipt} title="Send a quotation" hint="The customer gets the quotation link">
            <ActForm action={sendChatQuote.bind(null, id)} className="flex flex-col gap-2">
              <div className={labelCls}>Quotation<ModernSelect name="quoteId" defaultValue="" ariaLabel="Quotation" className="normal-case tracking-normal" placeholder="Latest sent quotation" options={[{ value: "", label: "Latest sent quotation", hint: "Most recent Sent or Accepted" }, ...sendableQuotes.map((q) => ({ value: String(q._id), label: `${q.no} · ${q.status}`, hint: aed(q.totals.totalFils) }))]} /></div>
              <p className="text-sm text-mut">Only Sent or Accepted quotations can go. The customer gets the quotation link — there is no PDF version to attach. Needs the 24-hour window.</p>
              <button className="btn btn-wa self-start" disabled={!ready || !free || optedOut}><Send size={16} aria-hidden />Send quotation link</button>
            </ActForm></Tool>

          {ready && free && !optedOut && <Tool Icon={LayoutTemplate} title="Send a template instead" hint="Approved WhatsApp templates"><TemplateForm id={id} list={tpl} /></Tool>}
        </div>
      </footer>
    </section>

    {/* Right pane: customer, controls, lead, orders, quotations. Stacks under the chat on phones. */}
    <div className="flex min-w-0 flex-col gap-3">
      <Panel className={panelCls} title="Customer" more={<More href={`/admin/customers/${c.customerId}/`}>Open</More>}><Pad>
        <KV items={[
          ["Name", customer?.name || c.name], ["Company", customer?.company ?? ""], ["Phone", showPhone(c.phone)],
          ["Email", customer?.email ?? ""], ["Emirate", customer?.emirate ?? ""],
          ["WhatsApp consent", customer?.consent ? `${customer.consent.whatsapp}${customer.consent.source ? ` (${customer.consent.source})` : ""}` : "unknown"],
          ["Tags", (customer?.tags ?? []).join(", ")],
          ...Object.entries(customer?.customFields ?? {}).map(([k, v]): [string, string] => [k, v]),
          ["Owner", <Who key="o" name={c.ownerId ? who[c.ownerId] : null} />],
        ]} />
      </Pad></Panel>

      <Panel className={panelCls} title="Chat controls"><Pad><div className="flex flex-col gap-3">
        <ActForm action={setChatStatus.bind(null, id)} className="flex flex-col gap-2.5 rounded-2xl bg-soft/60 p-3">
          <div className={labelCls}>Status<ModernSelect name="status" defaultValue={st} ariaLabel="Status" className="normal-case tracking-normal" options={CONV_STATUS.map((x) => ({ value: x, label: cap(x), hint: x === "open" ? "Needs a reply" : x === "pending" ? "Waiting on the customer" : x === "resolved" ? "Done — nothing owed" : "Paused until a date" }))} /></div>
          <div className="grid grid-cols-2 gap-2">
            <label className={labelCls}>Snooze until<input name="date" type="date" className="input font-normal normal-case" /></label>
            <label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal normal-case" /></label>
          </div>
          <button className="btn btn-soft bg-white">Save status</button>
        </ActForm>
        <ActForm action={snoozeChat.bind(null, id)} className="flex flex-col gap-2.5 rounded-2xl bg-soft/60 p-3">
          <div className="grid grid-cols-2 gap-2">
            <label className={labelCls}>Snooze to date<input name="date" type="date" required className="input font-normal normal-case" /></label>
            <label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal normal-case" /></label>
          </div>
          <button className="btn btn-soft bg-white"><Clock size={15} aria-hidden />Snooze</button>
        </ActForm>
        {c.status === "snoozed" && c.snoozedUntil && <p className="text-sm text-mut">Snoozed until {when(c.snoozedUntil)}. A new customer message wakes it at once.</p>}
        <ActForm action={setChatPriority.bind(null, id)} className="flex items-end gap-2">
          <div className={`${labelCls} min-w-0 flex-1`}>Priority<ModernSelect name="priority" defaultValue={c.priority ?? "normal"} ariaLabel="Priority" className="normal-case tracking-normal" options={PRIORITIES.map((x) => ({ value: x, label: cap(x) }))} /></div>
          <button className="btn btn-soft shrink-0">Save priority</button>
        </ActForm>
        <ActForm action={setChatTags.bind(null, id)} className="flex items-end gap-2">
          <label className={`${labelCls} min-w-0 flex-1`}>Tags, separated by commas<input name="tags" defaultValue={(c.tags ?? []).join(", ")} placeholder="vip, fire-alarm, amc" className="input font-normal normal-case" /></label>
          <button className="btn btn-soft shrink-0">Save tags</button>
        </ActForm>
        {canAssign
          ? <ActForm action={assignChat.bind(null, id)} className="flex flex-wrap items-end gap-2">
              <div className={`${labelCls} min-w-0 flex-1`}>Assign to<ModernSelect name="staffId" defaultValue={c.ownerId ?? ""} ariaLabel="Assign to" className="normal-case tracking-normal" placeholder="No owner" options={[{ value: "", label: "No owner" }, ...staff.map((x) => ({ value: x.id, label: x.name }))]} /></div>
              <button className="btn btn-soft shrink-0">Assign</button>
              <p className="w-full text-sm text-mut">Chat, customer, lead and open order handler move together.</p>
            </ActForm>
          : <p className="text-sm text-mut">Owner: {c.ownerId ? who[c.ownerId] ?? "staff" : "no owner"}. HR can hand this chat over.</p>}
        {c.waitingSince && <ActButton action={chatDone.bind(null, id)} className="btn btn-soft w-full" ask={{ title: "No reply needed?", text: "The chat is resolved and leaves the waiting list. Nothing is deleted.", yes: "No reply needed", no: "Keep waiting" }}>No reply needed</ActButton>}
      </div></Pad></Panel>

      {lead && canLead ? <>
        <Panel className={panelCls} title="Pipeline lead" more={<More href={`/admin/leads/${lead._id}/`}>Open in Pipeline</More>}><Pad>
          <KV items={[["Wants", lead.summary], ["Stage", lead.stage], ["Owner", <Who key="w" name={lead.ownerId ? who[lead.ownerId] : null} />], ["Received", when(lead.createdAt)], ["Follow-up", lead.followUpAt ? when(lead.followUpAt) : ""]]} />
          <ActForm action={setChatFollowUp.bind(null, id)} className="mt-3 flex flex-wrap items-end gap-2">
            <label className={labelCls}>Follow up on<input name="date" type="date" className="input font-normal normal-case" /></label>
            <label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal normal-case" /></label>
            <button className="btn btn-soft">Set follow-up</button>
          </ActForm>
        </Pad></Panel>
        <StageBar id={String(lead._id)} stage={lead.stage} />
        {has(s.roles, ["hr"]) && <Panel className={panelCls} title="Hand over lead"><Pad><OwnerSelect id={String(lead._id)} ownerId={lead.ownerId} staff={staff.map((x) => ({ id: x.id, name: x.name }))} /></Pad></Panel>}
        <Link href={`/admin/quotes/new/?lead=${lead._id}`} className="btn btn-soft">Create quotation</Link>
      </> : canLead ? <Panel className={panelCls} title="Pipeline lead"><Pad>
        <p className="mb-2.5 text-mut">No Pipeline lead for this customer yet. The chat above is the conversation; a lead is the deal to follow up.</p>
        <ActForm action={createLeadFromChat.bind(null, id)} className="flex flex-col gap-2">
          <input name="summary" maxLength={200} placeholder="What do they need?" aria-label="What do they need" className="input" />
          <button className="btn btn-soft self-start">Create lead from this chat</button>
        </ActForm>
      </Pad></Panel> : null}

      <Panel className={panelCls} title="Orders"><Pad>
        {recentOrders.length ? <ul className="flex flex-col gap-2">{recentOrders.map((o) => <li key={String(o._id)} className="flex flex-wrap items-center gap-2 rounded-2xl bg-soft/60 px-3.5 py-2.5 transition-colors hover:bg-soft"><ShoppingBag size={16} aria-hidden className="shrink-0 text-mut" />
          {has(s.roles, ["orders", "accounts"]) ? <Link href={`/admin/orders/${o._id}/`} className="font-semibold break-words hover:underline">{o.no}</Link> : <span className="font-semibold break-words">{o.no}</span>}
          {lead?.orderId && String(lead.orderId) === String(o._id) && <Chip t="Linked — same checkout" k="b" />}
          <Chip t={o.status} /><span className="text-sm text-mut">{aed(o.totals.totalFils)} · handler {o.handlerId ? who[o.handlerId] ?? "staff" : "none"} · {when(o.createdAt)}</span>
        </li>)}</ul> : <p className="flex items-center gap-2 text-mut"><ShoppingBag size={16} aria-hidden />No orders yet.</p>}
      </Pad></Panel>

      <Panel className={panelCls} title="Quotations"><Pad>
        {recentQuotes.length ? <ul className="flex flex-col gap-2">{recentQuotes.map((q) => <li key={String(q._id)} className="flex flex-wrap items-center gap-2 rounded-2xl bg-soft/60 px-3.5 py-2.5 transition-colors hover:bg-soft"><Receipt size={16} aria-hidden className="shrink-0 text-mut" />
          <Link href={`/admin/quotes/${q._id}/`} className="font-semibold hover:underline">{q.no}</Link>
          <Chip t={q.status} /><span className="text-sm text-mut">{aed(q.totals.totalFils)} · valid until {when(q.validUntil)}</span>
          {(q.status === "Sent" || q.status === "Accepted") && <ActButton action={sendChatQuote.bind(null, id)} data={{ quoteId: String(q._id) }} disabled={!ready || !free || optedOut} className="btn btn-soft">Send link</ActButton>}
        </li>)}</ul> : <p className="flex items-center gap-2 text-mut"><Receipt size={16} aria-hidden />No quotations yet.</p>}
        {lead && canLead && <Link href={`/admin/quotes/new/?lead=${lead._id}`} className="btn btn-soft mt-3">New quotation</Link>}
      </Pad></Panel>

      <Panel className={panelCls} title="Task"><Pad>
        <ActForm action={createTaskFromChat.bind(null, id)} reset className="flex flex-col gap-2">
          <label className={labelCls}>Task<input name="title" required maxLength={200} placeholder="What needs doing?" aria-label="Task title" className="input font-normal normal-case" /></label>
          <div className={labelCls}>Who<ModernSelect name="assigneeId" defaultValue={s.id} ariaLabel="Who" className="normal-case tracking-normal" options={allStaff.map((x) => ({ value: x.id, label: x.name, ...(x.id === s.id ? { hint: "You" } : {}) }))} /></div>
          <div className="grid grid-cols-2 gap-2">
            <label className={labelCls}>Due date<input name="date" type="date" className="input font-normal normal-case" /></label>
            <label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal normal-case" /></label>
          </div>
          <button className="btn btn-soft self-start"><ClipboardList size={16} aria-hidden />Create task</button>
        </ActForm>
      </Pad></Panel>
    </div>
  </div></>;
}
