"use server";
import { ObjectId, type Filter } from "mongodb";
import { z } from "zod";
import { has } from "@/core/access";
import { CONV_STATUS, PRIORITIES, fillVars, normalizeTags, varNames, type ConvStatus } from "@/core/crm-plus";
import { fromDay, pastDueError } from "@/core/dates";
import { aed } from "@/core/money";
import { breakdown, vatNote } from "@/core/pricing";
import { env } from "@/env";
import type { Quote } from "../crm-types";
import type { Product } from "../types";
import { conversations, quickReplies, addInternalNote, markConversationRead } from "../repos/conversations";
import { assignLead, createLead } from "../repos/leads";
import { customers, leads, listStaff, log, staffWith } from "../repos/people";
import { orders } from "../repos/orders";
import { quotes } from "../repos/quotes";
import { products, shopStockDefaults, shopVat, toCard } from "../repos/catalog";
import { createTask, linkFor } from "../repos/tasks";
import { act, audit, Denied, slow, type Result, type Staff } from "../staff";
import { MEDIA_LIMITS, sendImageFromKey, sendMedia, sendTemplate, sendText } from "../whatsapp/client";
type P = Result | null;
const oid = (s: string) => { if (typeof s !== "string" || !/^[a-f0-9]{24}$/.test(s)) throw new Error("Record not found"); return new ObjectId(s); };
const str = (f: FormData, k: string, n = 2000) => String(f.get(k) ?? "").trim().slice(0, n);
/** Every inbox action goes through here: role is checked by act(), ownership here. */
async function myChat(s: Staff, id: string) {
  const c = await conversations().findOne({ _id: oid(id) }); if (!c) throw new Error("Chat not found");
  if (s.own && c.ownerId !== s.id) throw new Denied();
  return c;
}
async function maySend(s: Staff, id: string) {
  const c = await myChat(s, id), customer = await customers().findOne({ _id: c.customerId });
  if (customer?.consent?.whatsapp === "opted-out") throw new Error("This customer replied STOP. Do not message them until they reply START.");
  await slow("wa-send", 120, 60, s);
  return { c, customer };
}
const openLeadFor = (customerId: ObjectId) => leads().findOne({ customerId, stage: { $in: ["New", "Contacted", "Quoted"] } }, { sort: { createdAt: -1 } });
const site = () => env.SITE_URL.replace(/\/$/, "");

export const setChatStatus = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const c = await myChat(s, id), status = z.enum(CONV_STATUS).parse(f.get("status")) as ConvStatus, now = new Date();
  let snoozedUntil: Date | null = null;
  if (status === "snoozed") { snoozedUntil = fromDay(str(f, "date"), str(f, "time") || "09:00"); if (!snoozedUntil || snoozedUntil <= now) throw new Error("Choose a future date and time to snooze until"); }
  const waitingSince = status === "resolved" ? null : c.waitingSince ?? (status === "open" && c.lastInboundAt && (!c.lastOutboundAt || c.lastInboundAt > c.lastOutboundAt) ? c.lastInboundAt : null);
  await conversations().updateOne({ _id: c._id }, { $set: { status, snoozedUntil, waitingSince, ...(status === "resolved" && { lastReadAt: now }) } });
  if (status === "resolved") await leads().updateMany({ customerId: c.customerId }, { $set: { waitingSince: null } });
  await audit(s, "Set chat status", id, { status, snoozedUntil }); return `Chat is now ${status}`;
});
export const snoozeChat = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const c = await myChat(s, id), until = fromDay(str(f, "date"), str(f, "time") || "09:00");
  if (!until || until <= new Date()) throw new Error("Choose a future date and time to snooze until");
  await conversations().updateOne({ _id: c._id }, { $set: { status: "snoozed", snoozedUntil: until } });
  await audit(s, "Snoozed chat", id, { until }); return "Chat snoozed";
});
export const setChatPriority = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const c = await myChat(s, id), priority = z.enum(PRIORITIES).parse(f.get("priority"));
  await conversations().updateOne({ _id: c._id }, { $set: { priority } });
  await audit(s, "Set chat priority", id, { priority }); return `Priority is ${priority}`;
});
export const setChatTags = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const c = await myChat(s, id), tags = normalizeTags(str(f, "tags", 500));
  await conversations().updateOne({ _id: c._id }, { $set: { tags } });
  /* Customer tags only ever gain these; removing a chat tag never strips a contact tag. */
  const customer = await customers().findOne({ _id: c.customerId }, { projection: { tags: 1 } });
  await customers().updateOne({ _id: c.customerId }, { $set: { tags: normalizeTags([...(customer?.tags ?? []), ...tags]) } });
  await audit(s, "Set chat tags", id, { tags }); return tags.length ? "Tags saved" : "Tags cleared";
});
/** Assignment keeps chat, customer, lead and the open order's handler pointing at one person. */
export const assignChat = async (id: string, _: P, f: FormData) => act(["hr"], async (s) => {
  const c = await myChat(s, id), to = str(f, "staffId"), lead = await openLeadFor(c.customerId), now = new Date();
  if (!to) {
    if (lead) await leads().updateOne({ _id: lead._id }, { $set: { ownerId: null, assignedAt: null, updatedAt: now } });
    await Promise.all([
      conversations().updateMany({ customerId: c.customerId }, { $set: { ownerId: null } }),
      customers().updateOne({ _id: c.customerId }, { $set: { ownerId: null } }),
      orders().updateMany({ customerId: c.customerId, status: { $in: ["New", "Confirmed", "Preparing"] } }, { $set: { handlerId: null, updatedAt: now } }),
    ]);
    await log({ customerId: c.customerId, leadId: lead?._id, kind: "assign", title: `${s.name} removed the owner from this chat` });
    await audit(s, "Unassigned chat", id, {}); return "Owner removed";
  }
  const who = (await staffWith("sales", "hr", "admin")).find((x) => x.id === to); if (!who) throw new Error("This person cannot receive chats");
  if (lead) { const r = await assignLead(String(lead._id), to, s.name, lead.ownerId); if (!r.ok) throw new Error(`${r.owner} already has this enquiry. The list is now up to date.`); }
  else {
    await Promise.all([
      conversations().updateMany({ customerId: c.customerId }, { $set: { ownerId: to } }),
      customers().updateOne({ _id: c.customerId }, { $set: { ownerId: to } }),
    ]);
    await log({ customerId: c.customerId, kind: "assign", title: `${s.name} gave this chat to ${who.name}` });
  }
  /* assignLead only fills an empty order handler; from the inbox the handler follows the owner. */
  await orders().updateMany({ customerId: c.customerId, status: { $in: ["New", "Confirmed", "Preparing"] } }, { $set: { handlerId: to, updatedAt: now } });
  await audit(s, "Assigned chat", id, { to }); return `Chat assigned to ${who.name}`;
});
export const markChatRead = async (id: string) => act(["hr", "sales", "orders"], async (s) => { await myChat(s, id); await markConversationRead(id); return "Read"; });
export const chatNote = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  await myChat(s, id); const text = str(f, "text", 4000); if (!text) throw new Error("Write the note first");
  await addInternalNote(id, s.name, text); await audit(s, "Added internal note", id, {}); return "Note saved for staff only";
});
export const chatTemplateFull = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  await maySend(s, id);
  const vals = (k: string) => f.getAll(k).map((v) => String(v).slice(0, 500));
  await sendTemplate(id, s.name, str(f, "name"), { body: vals("v"), header: vals("hv"), buttons: vals("bv"), headerMediaLink: str(f, "headerMediaLink", 1000), headerMediaName: str(f, "headerMediaName", 120) });
  await audit(s, "Sent WhatsApp template", id, { name: str(f, "name") }); return "Sent";
});

/* ---- Quick replies: admin/HR manage them, inbox roles use them ---- */
export const saveQuickReply = async (_: P, f: FormData) => act(["hr"], async (s) => {
  const title = str(f, "title", 80), text = str(f, "text", 2000), shortcut = normalizeTags(str(f, "shortcut", 40))[0] ?? "", active = f.get("active") !== "off", id = str(f, "id"), now = new Date();
  if (!title || !text) throw new Error("Give the quick reply a title and its text");
  const unknown = varNames(text).filter((v) => !["name", "company", "phone", "staff"].includes(v));
  if (unknown.length) throw new Error(`Only {{name}}, {{company}}, {{phone}} and {{staff}} can be filled in. Remove {{${unknown[0]}}}`);
  if (id) { const r = await quickReplies().updateOne({ _id: oid(id) }, { $set: { title, text, shortcut, active, updatedAt: now } }); if (!r.matchedCount) throw new Error("Quick reply not found"); }
  else await quickReplies().insertOne({ _id: new ObjectId(), title, text, shortcut, active, by: s.name, createdAt: now, updatedAt: now });
  await audit(s, "Saved quick reply", id || title, { title }); return "Quick reply saved";
});
export const deleteQuickReply = async (id: string) => act(["hr"], async (s) => {
  const r = await quickReplies().deleteOne({ _id: oid(id) }); if (!r.deletedCount) throw new Error("Quick reply not found");
  await audit(s, "Deleted quick reply", id, {}); return "Quick reply deleted";
});
export const useQuickReply = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const { c, customer } = await maySend(s, id), qr = await quickReplies().findOne({ _id: oid(str(f, "quickReplyId")), active: true });
  if (!qr) throw new Error("That quick reply is no longer available");
  const text = fillVars(qr.text, { name: customer?.name || c.name, company: customer?.company ?? "", phone: c.phone, staff: s.name });
  const left = varNames(text); if (left.length) throw new Error(`This reply needs {{${left[0]}}}, which is empty for this customer`);
  await sendText(id, s.name, text); await audit(s, "Sent quick reply", id, { title: qr.title }); return "Sent";
});

/* ---- Media, product and quotation sends (24-hour window enforced in the client) ---- */
export const sendChatMedia = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  await maySend(s, id);
  const file = f.get("file"); if (!(file instanceof File) || !file.size) throw new Error("Choose a photo or PDF first");
  if (file.size > MEDIA_LIMITS.pdf) throw new Error("That file is over 4 MB. Send a smaller one, or send it from your phone.");
  const byExt: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf" };
  const ext = file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "", mime = byExt[ext] && (!file.type || file.type === byExt[ext]) ? byExt[ext] : "";
  if (!mime) throw new Error("Send a JPG, PNG or WebP photo, or a PDF");
  await sendMedia(id, s.name, { buffer: Buffer.from(await file.arrayBuffer()), mime, filename: file.name, caption: str(f, "caption", 1024) });
  await audit(s, "Sent WhatsApp file", id, { filename: file.name.slice(0, 120), mime }); return "Sent";
});
export const sendChatProduct = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  await maySend(s, id);
  const q = str(f, "product", 200); if (!q) throw new Error("Type a product name or part number");
  /* Named public fields only: cost and margin are never loaded for a customer message. */
  const fields = { slug: 1, name: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1, vatBpsOverride: 1, pricesIncludeVatOverride: 1, images: { $slice: 1 } } as const;
  let row: Product | null = null;
  if (/^\d+$/.test(q)) row = await products().findOne({ _id: Number(q), hidden: false }, { projection: fields }) as Product | null;
  if (!row) row = await products().findOne({ slug: q.toLowerCase(), hidden: false }, { projection: fields }) as Product | null;
  if (!row) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const found = await products().find({ hidden: false, $or: [{ name: rx }, { sku: rx }] }, { projection: fields }).limit(3).toArray() as Product[];
    if (!found.length) throw new Error("No product matches. Check the name or part number.");
    if (found.length > 1) throw new Error(`More than one product matches: ${found.map((x) => x.slug).join(", ")}. Type the exact slug.`);
    row = found[0]!;
  }
  const [vat, sd] = await Promise.all([shopVat(), shopStockDefaults()]), card = toCard(row, vat, sd);
  const price = card.priceFils === null ? "Price on request" : `${aed(breakdown(card.priceFils, card).grossFils)} incl. VAT (${vatNote(card)})`;
  const text = [card.name, card.brand ? `Brand: ${card.brand}` : "", card.sku ? `SKU / model: ${card.sku}` : "", `Price: ${price}`, `Stock: ${card.stockLabel}`, `${site()}/product/${card.slug}/`].filter(Boolean).join("\n");
  await sendImageFromKey(id, s.name, card.image?.key ?? null, text);
  await audit(s, "Sent product on WhatsApp", id, { slug: card.slug }); return "Product sent";
});
export const sendChatQuote = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const { c } = await maySend(s, id), quoteId = str(f, "quoteId");
  const where: Filter<Quote> = quoteId ? { _id: oid(quoteId), customerId: c.customerId } : { customerId: c.customerId };
  const q = await quotes().findOne({ ...where, status: { $in: ["Sent", "Accepted"] } }, { sort: { updatedAt: -1 } });
  if (!q) throw new Error(quoteId ? "That quotation is a draft or belongs to someone else. Mark it Sent first." : "No sent quotation for this customer yet. Create one and mark it Sent first.");
  const valid = q.validUntil.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" });
  /* Link only: there is no safe customer PDF route, only the token quotation page. */
  const text = `Hello, here is quotation ${q.no}.\nTotal: ${aed(q.totals.totalFils)} incl. VAT\nValid until: ${valid}\n${site()}/quote/${q.token}/`;
  await sendText(id, s.name, text);
  await log({ customerId: c.customerId, leadId: q.leadId, kind: "quote", title: `${s.name} sent quotation ${q.no} on WhatsApp`, by: s.name });
  await audit(s, "Sent quotation on WhatsApp", id, { no: q.no }); return "Quotation link sent";
});

/* ---- Create lead / task / follow-up from the chat ---- */
export const createLeadFromChat = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const c = await myChat(s, id), existing = await openLeadFor(c.customerId);
  if (existing) return { msg: "This customer already has an open enquiry", href: `/admin/leads/${existing._id}/` };
  const customer = await customers().findOne({ _id: c.customerId });
  const summary = str(f, "summary", 200) || c.lastText.slice(0, 200) || "WhatsApp enquiry";
  const owner = c.ownerId ?? customer?.ownerId ?? (s.own ? s.id : null), keep = owner && (await staffWith("sales", "hr", "admin")).some((x) => x.id === owner);
  const { leadId } = await createLead({ ...(keep && { keepFor: { id: owner, by: s.name } }), contact: { name: customer?.name || c.name, phone: c.phone, company: customer?.company ?? "", emirate: customer?.emirate ?? "" }, source: "whatsapp", summary, message: c.lastText });
  await audit(s, "Made an enquiry from a chat", id, { leadId }); return { msg: "Enquiry added", href: `/admin/leads/${leadId}/` };
});
export const createTaskFromChat = async (id: string, _: P, f: FormData) => act(["hr", "sales", "orders"], async (s) => {
  const c = await myChat(s, id), title = str(f, "title", 200); if (!title) throw new Error("Write what needs doing");
  const assigneeId = str(f, "assigneeId") || s.id;
  if (!(await listStaff()).some((x) => x.id === assigneeId)) throw new Error("Choose who should do it");
  const day = str(f, "date"), dueAt = day ? fromDay(day, str(f, "time") || "09:00") : null;
  if (day && !dueAt) throw new Error("Choose a real date");
  const past = pastDueError(dueAt); if (past) throw new Error(past);
  const lead = await openLeadFor(c.customerId), order = await orders().findOne({ customerId: c.customerId }, { sort: { createdAt: -1 } });
  let link: Awaited<ReturnType<typeof linkFor>> = null;
  if (lead && has(s.roles, ["hr", "sales"])) link = await linkFor("lead", String(lead._id), s).catch(() => null);
  else if (order && has(s.roles, ["orders", "accounts"])) link = await linkFor("order", String(order._id), s).catch(() => null);
  const taskId = await createTask({ title: `${title} (${c.name})`.slice(0, 240), assigneeId, dueAt, link, note: `From WhatsApp chat with ${c.name}, ${c.phone}` }, s);
  await audit(s, "Created task from chat", id, { taskId }); return { msg: "Task created", href: `/admin/tasks/${taskId}/` };
});
export const setChatFollowUp = async (id: string, _: P, f: FormData) => act(["hr", "sales"], async (s) => {
  const c = await myChat(s, id), lead = await openLeadFor(c.customerId);
  if (!lead) throw new Error("Make an enquiry first, then set the follow-up");
  if (s.own && lead.ownerId !== s.id) throw new Denied();
  const day = str(f, "date"), at = day ? fromDay(day, str(f, "time") || "09:00") : null;
  if (day && !at) throw new Error("Choose a real date");
  const past = pastDueError(at); if (past) throw new Error(past);
  await leads().updateOne({ _id: lead._id }, { $set: { followUpAt: at, updatedAt: new Date() } });
  if (at) await conversations().updateOne({ _id: c._id }, { $set: { status: "snoozed", snoozedUntil: at } });
  await audit(s, "Set follow-up from chat", id, { at }); return at ? "Follow-up set and chat snoozed until then" : "Follow-up removed";
});
