import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Check, CheckCheck, ChevronDown, CircleAlert, Clock, FileText, ImagePlus, LayoutTemplate, Package, Receipt, Send, StickyNote, Zap } from "lucide-react";
import { ActButton, ActForm } from "@/components/admin/act";
import { ChatTools, MarkReadOnOpen } from "@/components/admin/crm-inbox";
import { OwnerSelect, StageBar } from "@/components/admin/lead-bits";
import { Refresh, ToEnd } from "@/components/admin/refresh";
import { TemplateForm } from "@/components/admin/template-form";
import { Avatar, Chip, Fold, KV, More, Pad, Panel, Status, when, Who, type Tone } from "@/components/admin/ui";
import { ModernSelect } from "@/components/admin/modern-select";
import { has } from "@/core/access";
import { canReplyFreely } from "@/core/conversation";
import { CONV_WORD, PRIORITIES, effectiveStatus, isUnread, windowLeftMs, type ConvStatus, type Priority } from "@/core/crm-plus";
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
export const metadata = { title: "WhatsApp chat" };
const TICK = { received: null, sending: Clock, sent: Check, delivered: CheckCheck, read: CheckCheck, failed: CircleAlert } as const;
const STATUS_TONE: Record<ConvStatus, Tone> = { open: "b", pending: "a", resolved: "g", snoozed: "n" };
const PRIORITY_TONE: Record<Priority, Tone> = { low: "n", normal: "n", high: "a", urgent: "r" };
const cap = (x: string) => x[0]!.toUpperCase() + x.slice(1);
const labelCls = "flex min-w-0 flex-col gap-1.5 text-[.9375rem] font-medium";
const windowText = (lastInboundAt: Date | null, now: Date) => {
  const left = windowLeftMs(lastInboundAt, now);
  if (!left) return "They wrote more than 24 hours ago, so WhatsApp allows only an approved template.";
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return `You can answer freely for another ${h ? `${h} h ` : ""}${m} min.`;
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
  const off = !ready || !free || optedOut;
  const tools = [
    { id: "note", label: "Note for staff", icon: <StickyNote size={17} aria-hidden />, body: <ActForm action={chatNote.bind(null, id)} reset className="flex flex-col gap-2"><textarea name="text" rows={2} maxLength={4000} aria-label="Internal note" placeholder="Only staff see this. It is never sent to the customer." className="input resize-none" /><button className="btn btn-tint self-start">Save note</button></ActForm> },
    { id: "quick", label: "Quick replies", icon: <Zap size={17} aria-hidden />, body: <div className="flex flex-col gap-2">
              {replies.filter((r) => r.active).map((r) => <ActButton key={String(r._id)} action={useQuickReply.bind(null, id)} data={{ quickReplyId: String(r._id) }} disabled={!ready || !free || optedOut} className="btn btn-soft !min-h-12 justify-between text-left" label={`Send quick reply ${r.title}`}><span className="truncate">{r.title}</span>{r.shortcut && <span className="shrink-0 text-sm font-normal text-mut">/{r.shortcut}</span>}</ActButton>)}
              {!replies.some((r) => r.active) && <p className="text-mut">No quick replies yet.{canManageReplies ? " Add the first one below." : " Ask HR or an admin to add some."}</p>}
              {!free && <p className="text-sm text-mut">They wrote more than 24 hours ago. Use a template instead.</p>}
              {canManageReplies && <>
                <ActForm action={saveQuickReply} reset className="flex flex-col gap-2 border-t border-line pt-3">
                  <p className="font-semibold">New quick reply</p>
                  <input name="title" required maxLength={80} placeholder="Title, e.g. Price list" aria-label="Quick reply title" className="input" />
                  <textarea name="text" required rows={3} maxLength={2000} placeholder="Hello {{name}} from {{company}}, this is {{staff}}…" aria-label="Quick reply text" className="input resize-none" />
                  <input name="shortcut" maxLength={40} placeholder="Shortcut (optional)" aria-label="Quick reply shortcut" className="input" />
                  <p className="text-sm text-mut">Blanks you can use: {"{{name}} {{company}} {{phone}} {{staff}}"}</p>
                  <button className="btn btn-tint self-start">Add quick reply</button>
                </ActForm>
                {replies.map((r) => <details key={String(r._id)} className="group/edit rounded-lg bg-soft p-3"><summary className="flex min-h-9 cursor-pointer items-center gap-2 font-medium"><span className="min-w-0 flex-1 truncate">Edit: {r.title}{r.active ? "" : " (off)"}</span><ChevronDown size={15} aria-hidden className="shrink-0 text-mut transition-transform duration-200 group-open/edit:rotate-180 motion-reduce:transition-none" /></summary>
                  <ActForm action={saveQuickReply} className="mt-2.5 flex flex-col gap-2">
                    <input type="hidden" name="id" value={String(r._id)} />
                    <input name="title" required maxLength={80} defaultValue={r.title} aria-label="Quick reply title" className="input" />
                    <textarea name="text" required rows={3} maxLength={2000} defaultValue={r.text} aria-label="Quick reply text" className="input resize-none" />
                    <input name="shortcut" maxLength={40} defaultValue={r.shortcut} aria-label="Quick reply shortcut" className="input" />
                    <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium"><input type="checkbox" name="active" value="off" defaultChecked={!r.active} className="check" /> Turn this reply off</label>
                    <button className="btn btn-tint self-start">Save</button>
                  </ActForm>
                  <ActButton action={deleteQuickReply.bind(null, String(r._id))} className="btn btn-soft mt-2" ask={{ title: "Delete this quick reply?", text: "Staff will no longer be able to send it.", yes: "Delete", no: "Keep it" }}>Delete</ActButton>
                </details>)}
              </>}
            </div> },
    { id: "file", label: "Photo or PDF", icon: <ImagePlus size={17} aria-hidden />, body: <ActForm action={sendChatMedia.bind(null, id)} reset className="flex flex-col gap-2">
      <input name="file" type="file" required accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf" aria-label="Photo or PDF" className="input file:mr-3 file:rounded-md file:border-0 file:bg-soft file:px-3 file:py-1.5 file:font-semibold" />
      <input name="caption" maxLength={1024} placeholder="Text under it (optional)" aria-label="Caption" className="input" />
      <button className="btn btn-wa self-start" disabled={off}><Send size={16} aria-hidden />Send file</button><p className="text-sm text-mut">JPG, PNG, WebP or PDF, up to 4 MB.</p></ActForm> },
    { id: "product", label: "Product", icon: <Package size={17} aria-hidden />, body: <ActForm action={sendChatProduct.bind(null, id)} reset className="flex flex-col gap-2">
      <label className={labelCls}>Which product?<input name="product" required list="inbox-products" placeholder="Name or part number" aria-label="Product" className="input font-normal" /></label>
      <datalist id="inbox-products">{productHints.map((x) => <option key={x._id} value={x.slug}>{x.name}{x.sku ? `, ${x.sku}` : ""}</option>)}</datalist>
      <button className="btn btn-wa self-start" disabled={off}><Send size={16} aria-hidden />Send product</button><p className="text-sm text-mut">The customer gets the photo, the price with VAT, the stock and the shop link.</p></ActForm> },
    { id: "quote", label: "Quotation", icon: <Receipt size={17} aria-hidden />, body: <ActForm action={sendChatQuote.bind(null, id)} className="flex flex-col gap-2">
      <div className={labelCls}>Which quotation?<ModernSelect name="quoteId" defaultValue="" ariaLabel="Quotation" placeholder="Latest sent quotation" options={[{ value: "", label: "Latest sent quotation" }, ...sendableQuotes.map((q) => ({ value: String(q._id), label: `${q.no}, ${q.status.toLowerCase()}`, hint: aed(q.totals.totalFils) }))]} /></div>
      <button className="btn btn-wa self-start" disabled={off}><Send size={16} aria-hidden />Send quotation link</button><p className="text-sm text-mut">Only a quotation marked as sent or accepted can go.</p></ActForm> },
    ...(ready && free && !optedOut ? [{ id: "template", label: "Template", icon: <LayoutTemplate size={17} aria-hidden />, body: <TemplateForm id={id} list={tpl} /> }] : []),
  ];
  return <><Refresh every={10} /><MarkReadOnOpen id={id} />
  <div className="chat">
    {/* Chats beside the open one, on a wide screen only. Elsewhere the list and the way back do this. */}
    <nav aria-label="Chats" className="overflow-y-auto border-r border-line max-2xl:hidden"><p className="sticky top-0 z-10 flex min-h-12 items-center bg-white px-4 font-semibold">Latest chats</p>
      <ul>{left.map((x) => { const on = String(x._id) === id, un = isUnread(x); return <li key={String(x._id)}><Link href={`/admin/inbox/${x._id}/`} aria-current={on ? "page" : undefined} className={`flex flex-col border-t border-line px-4 py-2.5 hover:bg-[#f5f7f8] ${on ? "bg-bluet" : ""}`}><span className="flex items-center gap-2"><span className={`min-w-0 flex-1 truncate ${un ? "font-bold" : "font-medium"}`}>{x.name}</span>{x.waitingSince && <Chip t={wait(x.waitingSince)} k="a" />}</span><span className={`truncate text-sm ${un ? "font-medium" : "text-mut"}`}>{x.lastText || "No message yet"}</span></Link></li>; })}</ul></nav>
    <section aria-label="Conversation" className="chat-main">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-3 py-2.5 lg:px-4">
        <Link href="/admin/inbox/" aria-label="Back to WhatsApp chats" title="Back to WhatsApp chats" className="press -mr-1 grid size-11 shrink-0 place-items-center rounded-lg hover:bg-soft"><ChevronLeft size={22} aria-hidden /></Link>
        <Avatar name={c.name} size={40} /><div className="min-w-0 flex-1"><h1 className="truncate text-lg leading-tight font-semibold tracking-tight">{c.name}</h1><a href={`tel:${c.phone}`} className="text-sm text-mut hover:text-ink hover:underline">{showPhone(c.phone)}</a></div>
        <Chip t={CONV_WORD[st]} k={STATUS_TONE[st]} />{c.priority && c.priority !== "normal" && <Chip t={`${cap(c.priority)} priority`} k={PRIORITY_TONE[c.priority]} />}</header>
      {c.waitingSince && !optedOut && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-warnt px-4 py-2"><p className="min-w-0 flex-1 basis-48 font-medium">Waiting for your answer for {wait(c.waitingSince)}.</p><ActButton action={chatDone.bind(null, id)} className="btn btn-soft !min-h-10" ask={{ title: "No reply needed?", text: "The chat counts as finished and leaves the waiting list. Nothing is deleted.", yes: "No reply needed", no: "Keep waiting" }}>No reply needed</ActButton></div>}
      {optedOut && <p className="bg-redt px-4 py-2.5 font-medium text-bad">This customer replied STOP. Do not message them until they reply START.</p>}
      <div className="min-h-48 flex-1 overflow-y-auto bg-[#e4e9e7] p-3.5 lg:p-4" tabIndex={0} aria-label="Messages">
        <ol className="flex flex-col gap-2">{list.map((m) => {
          const T = TICK[m.status];
          if (m.internal) return <li key={String(m._id)} className="pop max-w-[85%] self-center rounded-lg border border-[#e3c46a] bg-warnt px-3.5 py-2 lg:max-w-[70%]">
            <p className="text-sm font-semibold text-warn">Note for staff, not sent</p>
            <p className="break-words whitespace-pre-line">{m.text}</p>
            <p className="mt-0.5 text-xs text-mut">{when(m.at)}{m.by && `, ${m.by}`}</p></li>;
          return <li key={String(m._id)} className={`pop max-w-[85%] rounded-xl px-3.5 py-2 lg:max-w-[70%] ${m.direction === "out" ? "self-end rounded-br-sm bg-[#cfeedd]" : "self-start rounded-bl-sm bg-white"}`}>
            {m.mediaKey && (/\.(jpg|jpeg|png|webp)$/.test(m.mediaKey)
              ? <a href={`/admin/file/?message=${m._id}`} target="_blank"><img src={`/admin/file/?message=${m._id}`} alt={m.mediaName ?? "Photo in this chat"} className="mb-1.5 max-h-72 rounded-xl transition-transform duration-200 hover:scale-[1.01] motion-reduce:transition-none" /></a>
              : <a href={`/admin/file/?message=${m._id}`} className="btn btn-soft mb-1.5"><FileText size={17} aria-hidden />Open {m.mediaName ?? m.kind}</a>)}
            {m.text ? <p className="break-words whitespace-pre-line">{m.text}</p> : !m.mediaKey && <p className="text-mut">[{m.kind}, open WhatsApp to see it]</p>}
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-mut">{when(m.at)}{m.by && `, ${m.by}`}
              {m.templateName && <Chip t={`Template: ${m.templateName}`} />}{m.broadcastId && <Chip t="Group message" k="b" />}{m.automationId && <Chip t="Automatic" k="b" />}
              {T && <T size={14} aria-label={m.status} className={m.status === "failed" ? "text-bad" : m.status === "read" ? "text-blue" : ""} />}</p>
            {m.error && <p className="text-sm font-medium text-bad">{m.error}</p>}
          </li>;
        })}</ol><ToEnd n={list.length} />
      </div>
      <footer className="chat-foot">
        {!ready ? <div className="flex flex-wrap items-center gap-2.5"><p className="min-w-48 flex-1"><strong className="font-semibold">WhatsApp is not connected yet.</strong> <span className="text-mut">Answer from your phone.</span></p><a href={waLink(c.phone)} target="_blank" rel="noopener" className="btn btn-wa"><Send size={16} aria-hidden />Reply on my phone</a></div>
        : optedOut ? <p className="font-medium text-bad">Nothing can be sent while this customer said STOP.</p>
        : free ? <ActForm action={chatReply.bind(null, id)} reset className="flex items-end gap-2"><textarea name="text" rows={2} aria-label="Write a reply" placeholder={`Answer ${c.name}`} maxLength={4000} className="input flex-1 resize-none" /><button aria-label="Send" className="btn btn-wa min-h-13 shrink-0"><Send size={19} aria-hidden /><span className="max-sm:hidden">Send</span></button></ActForm>
        : <TemplateForm id={id} list={tpl} />}
        {ready && <p className="mt-1.5 text-sm text-mut">{windowText(c.lastInboundAt, now)}</p>}
        <ChatTools tools={tools} />
      </footer>
    </section>
    <div className="chat-side">
      <Panel title="Customer" more={<More href={`/admin/customers/${c.customerId}/`}>Open</More>}><Pad><KV items={[
        ["Name", customer?.name || c.name], ["Company", customer?.company ?? ""], ["Phone", showPhone(c.phone)], ["Email", customer?.email ?? ""], ["Emirate", customer?.emirate ?? ""],
        ["Offers", optedOut ? "Said no" : customer?.consent?.whatsapp === "opted-in" ? "Said yes" : "Not asked"], ["Tags", (customer?.tags ?? []).join(", ")],
        ...Object.entries(customer?.customFields ?? {}).map(([k, v]): [string, string] => [k, v]), ["Owner", <Who key="o" name={c.ownerId ? who[c.ownerId] : null} />]]} /></Pad></Panel>
      {lead && canLead ? <>
        <Panel title="Enquiry" more={<More href={`/admin/leads/${lead._id}/`}>Open</More>}><Pad><KV items={[["Wants", lead.summary], ["Received", when(lead.createdAt)], ["Follow-up", lead.followUpAt ? when(lead.followUpAt) : ""]]} /><div className="mt-3"><StageBar id={String(lead._id)} stage={lead.stage} /></div><Link href={`/admin/quotes/new/?lead=${lead._id}`} className="btn btn-red mt-3 w-full">Create quotation</Link></Pad></Panel>
        <Fold title="Remind me to follow up" now={lead.followUpAt ? when(lead.followUpAt) : "Not set"}><Pad className="!pt-3"><ActForm action={setChatFollowUp.bind(null, id)} className="grid grid-cols-2 items-end gap-2.5">
            <label className={labelCls}>Date<input name="date" type="date" className="input font-normal" /></label><label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal" /></label>
            <button className="btn btn-soft col-span-2">Set follow-up</button></ActForm></Pad></Fold></>
      : canLead ? <Panel title="Enquiry"><Pad><p className="mb-2.5 text-mut">Do they want to buy? Make an enquiry, so it is followed up.</p><ActForm action={createLeadFromChat.bind(null, id)} className="flex flex-col gap-2"><input name="summary" maxLength={200} placeholder="What do they need?" aria-label="What do they need" className="input" /><button className="btn btn-red">Create enquiry from this chat</button></ActForm></Pad></Panel> : null}
      <Panel title="Orders and quotations"><Pad>{recentOrders.length || recentQuotes.length ? <ul className="flex flex-col gap-2.5">
        {recentOrders.map((o) => <li key={String(o._id)}><span className="flex items-center justify-between gap-2">{has(s.roles, ["orders", "accounts"]) ? <Link href={`/admin/orders/${o._id}/`} className="font-semibold text-blue hover:underline">Order {o.no}</Link> : <span className="font-semibold">Order {o.no}</span>}<Status s={o.status} /></span><span className="block text-sm text-mut">{aed(o.totals.totalFils)}, {when(o.createdAt)}, handled by {o.handlerId ? who[o.handlerId] ?? "staff" : "nobody yet"}</span></li>)}
        {recentQuotes.map((q) => <li key={String(q._id)}><span className="flex items-center justify-between gap-2"><Link href={`/admin/quotes/${q._id}/`} className="font-semibold text-blue hover:underline">Quotation {q.no}</Link><Status s={q.status} /></span><span className="block text-sm text-mut">{aed(q.totals.totalFils)}, valid until {when(q.validUntil)}</span>{(q.status === "Sent" || q.status === "Accepted") && <ActButton action={sendChatQuote.bind(null, id)} data={{ quoteId: String(q._id) }} disabled={off} className="btn btn-soft mt-1.5 !min-h-10">Send link</ActButton>}</li>)}</ul> : <p className="text-mut">None yet.</p>}</Pad></Panel>
      <Fold title="State of this chat" now={`${CONV_WORD[st]}${c.status === "snoozed" && c.snoozedUntil ? ` until ${when(c.snoozedUntil)}` : ""}`}><Pad className="!pt-3 grid gap-3"><div role="group" aria-label="State of this chat" className="grid gap-1.5">{(["open", "pending", "resolved"] as const).map((x) => <ActButton key={x} action={setChatStatus.bind(null, id)} data={{ status: x }} disabled={st === x} className={`btn w-full disabled:!opacity-100 ${st === x ? "!bg-[#0b63b8] !text-white" : "btn-soft"}`}>{CONV_WORD[x]}</ActButton>)}</div>
        <ActForm action={snoozeChat.bind(null, id)} className="grid grid-cols-2 items-end gap-2.5 border-t border-line pt-3"><label className={labelCls}>Put off until<input name="date" type="date" required className="input font-normal" /></label><label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal" /></label><button className="btn btn-soft col-span-2">Put off</button></ActForm><p className="text-sm text-mut">A new message from the customer opens it again at once.</p></Pad></Fold>
      <Fold title="Owner" now={c.ownerId ? who[c.ownerId] ?? "Staff" : "Nobody yet"}><Pad className="!pt-3">{canAssign ? <ActForm action={assignChat.bind(null, id)} className="grid gap-2.5"><ModernSelect name="staffId" defaultValue={c.ownerId ?? ""} ariaLabel="Assign to" placeholder="No owner" options={[{ value: "", label: "No owner" }, ...staff.map((x) => ({ value: x.id, label: x.name }))]} /><button className="btn btn-soft">Give to this person</button><p className="text-sm text-mut">The chat, the customer, the enquiry and open orders move together.</p></ActForm> : <p className="text-mut">HR can give this chat to a colleague.</p>}
        {lead && has(s.roles, ["hr"]) && lead.ownerId !== c.ownerId && <div className="mt-3 border-t border-line pt-3"><p className="mb-1.5 text-sm text-mut">The enquiry has another owner:</p><OwnerSelect id={String(lead._id)} ownerId={lead.ownerId} staff={staff.map((x) => ({ id: x.id, name: x.name }))} /></div>}</Pad></Fold>
      <Fold title="Priority and tags" now={[`${cap(c.priority ?? "normal")} priority`, ...(c.tags ?? [])].join(", ")}><Pad className="!pt-3 grid gap-3">
        <ActForm action={setChatPriority.bind(null, id)} className="flex items-end gap-2"><div className={`${labelCls} flex-1`}>Priority<ModernSelect name="priority" defaultValue={c.priority ?? "normal"} ariaLabel="Priority" options={PRIORITIES.map((x) => ({ value: x, label: cap(x) }))} /></div><button aria-label="Save priority" className="btn btn-soft shrink-0">Save</button></ActForm>
        <ActForm action={setChatTags.bind(null, id)} className="flex items-end gap-2"><label className={`${labelCls} flex-1`}>Tags, with commas<input name="tags" defaultValue={(c.tags ?? []).join(", ")} placeholder="vip, amc" className="input font-normal" /></label><button aria-label="Save tags" className="btn btn-soft shrink-0">Save</button></ActForm></Pad></Fold>
      <Fold title="Give a task" now="To yourself or a colleague"><Pad className="!pt-3"><ActForm action={createTaskFromChat.bind(null, id)} reset className="grid grid-cols-2 gap-2.5">
        <label className={`${labelCls} col-span-2`}>What needs doing?<input name="title" required maxLength={200} aria-label="Task title" className="input font-normal" /></label>
        <div className={`${labelCls} col-span-2`}>Who<ModernSelect name="assigneeId" defaultValue={s.id} ariaLabel="Who" options={allStaff.map((x) => ({ value: x.id, label: x.name, ...(x.id === s.id ? { hint: "You" } : {}) }))} /></div>
        <label className={labelCls}>Due date<input name="date" type="date" className="input font-normal" /></label><label className={labelCls}>Time<input name="time" type="time" defaultValue="09:00" className="input font-normal" /></label>
        <button className="btn btn-soft col-span-2">Create task</button></ActForm></Pad></Fold>
    </div>
  </div></>;
}
