import "server-only";
import { ObjectId, type AnyBulkWriteOperation } from "mongodb";
import { broadcastEstimateFils, canBroadcast, fillVars, normalizeTags, varNames, WA_RATES_FILS, type WaCategory } from "@/core/crm-plus";
import { clampPage } from "@/core/paging";
import { env } from "@/env";
import type { Broadcast, BroadcastRecipient, Conversation, Customer, Message } from "../crm-types";
import { col } from "../db";
import { conversations, messages } from "./conversations";
import { customers, log } from "./people";
import { plainTemplate, templates, waReady } from "../whatsapp/client";

export const broadcasts = () => col<Broadcast>("broadcasts");
export const broadcastRecipients = () => col<BroadcastRecipient>("broadcastRecipients");
/* Segment ownerId: "" = any owner, null = no owner, otherwise a staff id. This matches inSegment(). */
export type SegmentInput = Broadcast["segment"];
const API = "https://graph.facebook.com/v24.0";
/** The most people one campaign can reach. */
export const MAX_AUDIENCE = 10_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function segmentFilter(s: SegmentInput): Record<string, unknown> {
  const f: Record<string, unknown> = {};
  const tags = normalizeTags(s.tags);
  if (tags.length) f.tags = { $all: tags };
  if (s.emirate) f.emirate = s.emirate;
  if (s.ownerId !== "") f.ownerId = s.ownerId;
  return f;
}
/** Audience preview. Broadcasts only ever go to opted-in customers; everyone else in the segment is counted as excluded. */
export async function audiencePreview(s: SegmentInput, category: WaCategory) {
  const f = segmentFilter(s);
  const [inSegment, optedIn, sample] = await Promise.all([
    customers().countDocuments(f as never),
    customers().countDocuments({ ...f, "consent.whatsapp": "opted-in" } as never),
    customers().find({ ...f, "consent.whatsapp": "opted-in" } as never, { projection: { name: 1, company: 1, emirate: 1 } }).sort({ lastContactAt: -1 }).limit(5).toArray(),
  ]);
  return { inSegment, optedIn, excluded: inSegment - optedIn, estimateFils: broadcastEstimateFils(optedIn, category), sample };
}
export async function listBroadcasts(page: number, per: number) {
  const total = await broadcasts().countDocuments({});
  const kept = clampPage(page, total, per);
  const items = await broadcasts().find({}).sort({ createdAt: -1, _id: -1 }).skip(kept.skip).limit(per).toArray();
  return { items, total, page: kept.page, pages: kept.pages, per };
}
export const getBroadcast = (id: string) => (/^[a-f0-9]{24}$/.test(id) ? broadcasts().findOne({ _id: new ObjectId(id) }) : null);
export async function listRecipients(broadcastId: ObjectId, page: number, per: number) {
  const total = await broadcastRecipients().countDocuments({ broadcastId });
  const kept = clampPage(page, total, per);
  const items = await broadcastRecipients().find({ broadcastId }).sort({ _id: 1 }).skip(kept.skip).limit(per).toArray();
  const people = await customers().find({ _id: { $in: items.map((r) => r.customerId) } }, { projection: { name: 1, company: 1 } }).toArray();
  const byId = new Map(people.map((c) => [String(c._id), c]));
  return { items: items.map((r) => ({ ...r, customerName: byId.get(String(r.customerId))?.name ?? r.phone, company: byId.get(String(r.customerId))?.company ?? "" })), total, page: kept.page, pages: kept.pages, per };
}

export async function createBroadcast(i: { name: string; templateName: string; category: WaCategory; vars: string[]; segment: SegmentInput; scheduledAt: Date | null; by: string; key?: string }) {
  if (i.key) { const same = await broadcasts().findOne({ key: i.key }); if (same) return same; }
  const approved = await templates();
  const t = approved.find((x) => x.name === i.templateName);
  if (!t) throw new Error(approved.length ? "Choose an approved template" : "No approved templates found. Connect WhatsApp and create a template in WhatsApp Manager first.");
  if (i.vars.length < t.vars || i.vars.slice(0, t.vars).some((v) => !v.trim())) throw new Error("Fill in every blank of the template");
  if (!plainTemplate(t)) throw new Error("This template needs a picture, file or button value, which a group message cannot fill in. Choose another template, or send this one from a chat.");
  /* WhatsApp knows the real category, so the cost estimate uses it instead of a guess. */
  const real = t.category.toLowerCase(), category = real in WA_RATES_FILS ? (real as WaCategory) : i.category, preview = await audiencePreview(i.segment, category);
  if (preview.optedIn > MAX_AUDIENCE) throw new Error(`One group message can reach at most ${MAX_AUDIENCE.toLocaleString("en")} people. Choose a tag or an emirate.`);
  const now = new Date(), _id = new ObjectId();
  const b: Broadcast = { _id, name: i.name, templateName: t.name, language: t.language, category, vars: i.vars.slice(0, t.vars), segment: { tags: normalizeTags(i.segment.tags), emirate: i.segment.emirate, ownerId: i.segment.ownerId }, status: i.scheduledAt ? "scheduled" : "draft", scheduledAt: i.scheduledAt, startedAt: null, finishedAt: null, total: preview.optedIn, sent: 0, delivered: 0, read: 0, failed: 0, skipped: 0, estimateFils: preview.estimateFils, by: i.by, createdAt: now, updatedAt: now, ...(i.key && { key: i.key }) };
  try { await broadcasts().insertOne(b); return b; }
  catch (e) { const same = i.key && (e as { code?: number }).code === 11000 ? await broadcasts().findOne({ key: i.key }) : null; if (same) return same; throw e; }
}

/** Queues one recipient row per opted-in customer. The unique key makes a retry safe: nobody is queued twice. */
export async function queueBroadcast(id: ObjectId) {
  const b = await broadcasts().findOne({ _id: id });
  if (!b) throw new Error("Group message not found");
  if (b.status === "sending") return b;
  if (b.status !== "draft" && b.status !== "scheduled") throw new Error("This group message can no longer be sent");
  const f = { ...segmentFilter(b.segment), "consent.whatsapp": "opted-in" };
  // Batch the upserts: one round trip per 500 recipients instead of one per recipient (10k cap).
  // Same unique key + $setOnInsert, so a retry/concurrent queue still never queues anyone twice;
  // a duplicate-key race on an op just means that recipient is already queued.
  let ops: AnyBulkWriteOperation<BroadcastRecipient>[] = [];
  const flush = async () => {
    if (!ops.length) return;
    const batch = ops; ops = [];
    try { await broadcastRecipients().bulkWrite(batch, { ordered: false }); }
    catch (e) {
      const errs = (e as { writeErrors?: { code?: number }[] }).writeErrors;
      if (!errs?.length || errs.some((x) => x.code !== 11000)) throw e;
    }
  };
  const cursor = customers().find(f as never, { projection: { phone: 1 } }).batchSize(500).limit(MAX_AUDIENCE);
  for await (const c of cursor) {
    const key = `${b._id}:${c._id}`;
    ops.push({ updateOne: { filter: { key }, update: { $setOnInsert: { broadcastId: b._id, customerId: c._id, phone: c.phone, key, status: "queued", waId: null, error: null, at: null } }, upsert: true } });
    if (ops.length >= 500) await flush();
  }
  await flush();
  const total = await broadcastRecipients().countDocuments({ broadcastId: b._id });
  if (!total) throw new Error("Nobody here has agreed to offers, so there is nobody to send to");
  const now = new Date();
  await broadcasts().updateOne({ _id: b._id, status: { $in: ["draft", "scheduled"] } }, { $set: { status: "sending", startedAt: b.startedAt ?? now, total, estimateFils: broadcastEstimateFils(total, b.category), updatedAt: now } });
  return (await broadcasts().findOne({ _id: b._id }))!;
}
/** Cancels only what has not been sent yet. Messages already sent stay sent and stay in the report. */
export async function cancelBroadcast(id: ObjectId) {
  const b = await broadcasts().findOne({ _id: id });
  if (!b) throw new Error("Group message not found");
  if (b.status === "sent" || b.status === "cancelled" || b.status === "failed") throw new Error("This group message is already finished, so it cannot be cancelled");
  const r = await broadcastRecipients().updateMany({ broadcastId: id, status: "queued" }, { $set: { status: "cancelled", error: "Cancelled before sending" } });
  await broadcasts().updateOne({ _id: id }, { $set: { status: "cancelled", finishedAt: new Date(), updatedAt: new Date() } });
  await rollupBroadcast(id, true);
  return r.modifiedCount;
}

async function conversationFor(c: Customer): Promise<Conversation> {
  const old = await conversations().findOne({ phone: c.phone });
  if (old) return old;
  const now = new Date();
  const conv: Conversation = { _id: new ObjectId(), phone: c.phone, name: c.name || c.phone, customerId: c._id, ownerId: c.ownerId, lastText: "", lastInboundAt: null, lastOutboundAt: null, waitingSince: null, updatedAt: now };
  try { await conversations().insertOne(conv); return conv; }
  catch { return (await conversations().findOne({ phone: c.phone })) ?? conv; }
}
/** `conv` is the chat an automation answers in: a customer with two numbers gets the reply on the one they wrote from. */
type WaSend = { customer: Customer; conv?: Conversation | null; by: string; broadcastId?: ObjectId | null; automationId?: ObjectId | null };
const notStopped = (c: Customer) => { if (c.consent?.whatsapp === "opted-out") throw new Error("This customer replied STOP, so nothing was sent"); };
/** Machine-sent messages keep the customer on the waiting list: only an answer from a person clears it. */
const noteSent = (id: ObjectId, text: string, at: Date) => conversations().updateOne({ _id: id }, { $set: { lastOutboundAt: at, lastText: text.slice(0, 200), updatedAt: at } });
/** Direct Meta Graph send to a phone/customer (the inbox client sends by conversation). The message row is saved first, linked to its broadcast/automation, and never auto-retried after an unclear answer. */
export async function sendWaTemplate(i: WaSend & { templateName: string; language: string; body: string; vars: string[] }) {
  if (!waReady()) throw new Error("WhatsApp is not connected yet"); notStopped(i.customer);
  const conv = i.conv ?? await conversationFor(i.customer), at = new Date();
  const text = i.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => i.vars[Number(n) - 1] ?? "");
  const m: Message = { _id: new ObjectId(), conversationId: conv._id, waId: null, direction: "out", kind: "template", text, mediaKey: null, status: "sending", error: null, by: i.by, at, broadcastId: i.broadcastId ?? null, automationId: i.automationId ?? null, templateName: i.templateName };
  await messages().insertOne(m);
  let r: Response, j: { messages?: { id: string }[]; error?: { error_user_msg?: string; message?: string } };
  try {
    r = await fetch(`${API}/${env.WHATSAPP_PHONE_ID}/messages`, { method: "POST", headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: conv.phone.replace(/^\+/, ""), type: "template", template: { name: i.templateName, language: { code: i.language }, ...(i.vars.length && { components: [{ type: "body", parameters: i.vars.map((text) => ({ type: "text", text })) }] }) } }), signal: AbortSignal.timeout(15_000) });
    j = await r.json().catch(() => ({}));
  } catch { await messages().updateOne({ _id: m._id }, { $set: { status: "failed", error: "No answer from WhatsApp" } }); throw new Error("WhatsApp did not answer"); }
  if (!r.ok || !j.messages?.[0]?.id) { const error = String(j.error?.error_user_msg ?? j.error?.message ?? "Refused").slice(0, 300); await messages().updateOne({ _id: m._id }, { $set: { status: "failed", error } }); throw new Error(error); }
  const waId = j.messages[0].id;
  await messages().updateOne({ _id: m._id }, { $set: { status: "sent", waId } });
  await noteSent(conv._id, text, at);
  return { waId, messageId: m._id, conversationId: conv._id };
}
/** Free-form text for automations. Caller must have checked the 24-hour window; this checks again. */
export async function sendWaText(i: WaSend & { text: string }) {
  if (!waReady()) throw new Error("WhatsApp is not connected yet"); notStopped(i.customer);
  const conv = i.conv ?? await conversationFor(i.customer), at = new Date();
  if (!conv.lastInboundAt || at.getTime() - new Date(conv.lastInboundAt).getTime() >= 86_400_000) throw new Error("Outside the 24-hour reply window");
  const m: Message = { _id: new ObjectId(), conversationId: conv._id, waId: null, direction: "out", kind: "text", text: i.text, mediaKey: null, status: "sending", error: null, by: i.by, at, broadcastId: i.broadcastId ?? null, automationId: i.automationId ?? null };
  await messages().insertOne(m);
  let r: Response, j: { messages?: { id: string }[]; error?: { error_user_msg?: string; message?: string } };
  try {
    r = await fetch(`${API}/${env.WHATSAPP_PHONE_ID}/messages`, { method: "POST", headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: conv.phone.replace(/^\+/, ""), type: "text", text: { body: i.text, preview_url: false } }), signal: AbortSignal.timeout(15_000) });
    j = await r.json().catch(() => ({}));
  } catch { await messages().updateOne({ _id: m._id }, { $set: { status: "failed", error: "No answer from WhatsApp" } }); throw new Error("WhatsApp did not answer"); }
  if (!r.ok || !j.messages?.[0]?.id) { const error = String(j.error?.error_user_msg ?? j.error?.message ?? "Refused").slice(0, 300); await messages().updateOne({ _id: m._id }, { $set: { status: "failed", error } }); throw new Error(error); }
  const waId = j.messages[0].id;
  await messages().updateOne({ _id: m._id }, { $set: { status: "sent", waId } });
  await noteSent(conv._id, i.text, at);
  return { waId, messageId: m._id, conversationId: conv._id };
}

/** Syncs recipient ticks from message statuses, then rolls the counts onto the broadcast. */
export async function rollupBroadcast(id: ObjectId, keepStatus = false) {
  const msgs = await messages().find({ broadcastId: id, waId: { $ne: null }, status: { $in: ["delivered", "read", "failed"] } }, { projection: { waId: 1, status: 1 } }).limit(10_000).toArray();
  // One updateMany per status (chunked waIds) instead of one updateOne per message.
  // Guards keep read terminal and cancelled/skipped untouched, as before; excluding the
  // target status skips recipients already in sync (this runs on every detail view).
  for (const status of ["delivered", "read", "failed"] as const) {
    const waIds = msgs.filter((m) => m.status === status && m.waId).map((m) => m.waId!);
    for (let i = 0; i < waIds.length; i += 1000)
      await broadcastRecipients().updateMany({ broadcastId: id, waId: { $in: waIds.slice(i, i + 1000) }, status: { $nin: ["read", "cancelled", "skipped", status] } }, { $set: { status } });
  }
  const rows = await broadcastRecipients().aggregate<{ _id: string; n: number }>([{ $match: { broadcastId: id } }, { $group: { _id: "$status", n: { $sum: 1 } } }]).toArray();
  const n = (s: string) => rows.find((r) => r._id === s)?.n ?? 0;
  const total = rows.reduce((s, r) => s + r.n, 0), read = n("read"), delivered = n("delivered") + read, sent = n("sent") + delivered;
  const b = await broadcasts().findOne({ _id: id });
  const done = total > 0 && n("queued") === 0 && n("sending") === 0;
  await broadcasts().updateOne({ _id: id }, { $set: { total: total || b?.total || 0, sent, delivered, read, failed: n("failed"), skipped: n("skipped") + n("cancelled"), updatedAt: new Date(), ...(!keepStatus && b?.status === "sending" && done && { status: sent === 0 && n("failed") > 0 ? "failed" as const : "sent" as const, finishedAt: new Date() }) } });
  return { total, sent, delivered, read, failed: n("failed"), skipped: n("skipped") + n("cancelled"), queued: n("queued") };
}

/** Cron worker: starts due scheduled broadcasts, then sends at most `limit` queued recipients with a small delay. Consent (STOP) is rechecked for every recipient at send time. */
export async function processDueBroadcasts(now = new Date(), limit = 20) {
  const out = { started: 0, sent: 0, failed: 0, skipped: 0, blocked: 0 };
  for (const b of await broadcasts().find({ status: "scheduled", scheduledAt: { $lte: now } }).sort({ scheduledAt: 1 }).limit(5).toArray()) {
    try { await queueBroadcast(b._id); out.started++; } catch (e) { await broadcasts().updateOne({ _id: b._id }, { $set: { status: "failed", finishedAt: now, updatedAt: now } }); console.error("Broadcast could not start", (e as Error).message); }
  }
  /* A run that was cut off mid-message leaves its row on "sending". Nobody knows if it arrived, so it is reported, never sent again. */
  await broadcastRecipients().updateMany({ status: "sending", $or: [{ at: null }, { at: { $lt: new Date(now.getTime() - 10 * 60_000) } }] }, { $set: { status: "failed", error: "Sending was interrupted. Check the chat before writing again.", at: now } });
  if (!waReady()) { out.blocked = await broadcastRecipients().countDocuments({ status: "queued" }); return out; }
  const approved = await templates();
  let left = limit;
  for (const b of await broadcasts().find({ status: "sending" }).sort({ startedAt: 1 }).limit(5).toArray()) {
    if (left <= 0) break;
    const t = approved.find((x) => x.name === b.templateName);
    if (!t) { // Empty list can mean Meta did not answer: leave queued rather than burn the campaign.
      if (approved.length) { await broadcastRecipients().updateMany({ broadcastId: b._id, status: "queued" }, { $set: { status: "failed", error: "Template is no longer approved" } }); await broadcasts().updateOne({ _id: b._id }, { $set: { status: "failed", finishedAt: new Date(), updatedAt: new Date() } }); await rollupBroadcast(b._id, true); }
      else out.blocked += await broadcastRecipients().countDocuments({ broadcastId: b._id, status: "queued" });
      continue;
    }
    while (left > 0) {
      const r = await broadcastRecipients().findOneAndUpdate({ broadcastId: b._id, status: "queued" }, { $set: { status: "sending", at: new Date() } }, { sort: { _id: 1 }, returnDocument: "after" });
      if (!r) break;
      left--;
      const c = await customers().findOne({ _id: r.customerId });
      if (!c || !canBroadcast(c)) { await broadcastRecipients().updateOne({ _id: r._id }, { $set: { status: "skipped", error: c ? "Not opted in at send time (STOP or consent removed)" : "Customer record gone", at: new Date() } }); out.skipped++; continue; }
      const vars = b.vars.map((v) => fillVars(v, { name: c.name, company: c.company, phone: c.phone, emirate: c.emirate })), blank = vars.flatMap(varNames)[0];
      if (blank) { await broadcastRecipients().updateOne({ _id: r._id }, { $set: { status: "skipped", error: `No ${blank} saved for this customer, so the message would have a gap`, at: new Date() } }); out.skipped++; continue; }
      try {
        const sent = await sendWaTemplate({ customer: c, by: `Broadcast: ${b.name}`, templateName: t.name, language: t.language, body: t.body, vars, broadcastId: b._id });
        await broadcastRecipients().updateOne({ _id: r._id }, { $set: { status: "sent", waId: sent.waId, error: null, at: new Date() } });
        await log({ customerId: c._id, kind: "message-out", title: `Group message sent: ${b.name}`, text: t.name, by: b.by });
        out.sent++;
      } catch (e) {
        await broadcastRecipients().updateOne({ _id: r._id }, { $set: { status: "failed", error: (e as Error).message.slice(0, 300), at: new Date() } });
        out.failed++;
      }
      if (left > 0) await sleep(200);
    }
    await rollupBroadcast(b._id);
  }
  return out;
}
