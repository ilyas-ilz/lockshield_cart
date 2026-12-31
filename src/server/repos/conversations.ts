import { ObjectId } from "mongodb";
import { applyMessage } from "@/core/conversation";
import { isStart, isStop, type ConvStatus } from "@/core/crm-plus";
import type { Conversation, Message, Order, QuickReply } from "../crm-types";
import { col, inTransaction } from "../db";
import { later } from "../later";
import { announce, insertLead, markReplied } from "./leads";
import { customers, leads, log, notify, upsertCustomer } from "./people";
export const conversations = () => col<Conversation>("conversations"), messages = () => col<Message>("messages"), quickReplies = () => col<QuickReply>("quickReplies");
export type Incoming = { waId: string; phone: string; name: string; direction: "in" | "out"; at: Date; kind: string; text: string; mediaId?: string | null };
const OPEN = ["New", "Contacted", "Quoted"] as const;
/** Saves one WhatsApp message exactly once, keeps the waiting clock right, and makes sure a lead exists.
    STOP/START only change consent (and close/reopen the chat): they never create a lead.
    A resolved or snoozed chat reopens when the customer writes again. */
export async function saveIncoming(m: Incoming): Promise<{ fresh: boolean; messageId?: string }> {
  if (await messages().findOne({ waId: m.waId }, { projection: { _id: 1 } })) return { fresh: false };
  try {
    const r = await inTransaction(async (s) => {
      const existed = await customers().findOne({ $or: [{ phone: m.phone }, { mergedPhones: m.phone }] }, { session: s, projection: { _id: 1 } }), c = await upsertCustomer({ name: m.name || m.phone, phone: m.phone }, s), old = await conversations().findOne({ phone: m.phone }, { session: s }), now = new Date(); 
      const conv: Conversation = old ?? { _id: new ObjectId(), /* The number they wrote from: after two records are joined, the reply must still go there. */ phone: m.phone, name: m.name || c.name, customerId: c._id, ownerId: c.ownerId, lastText: "", lastInboundAt: null, lastOutboundAt: null, waitingSince: null, updatedAt: m.at };
      const stop = m.direction === "in" && isStop(m.text), start = m.direction === "in" && isStart(m.text);
      const applied = applyMessage(conv, { direction: m.direction, at: m.at });
      /* STOP needs no answer, so it leaves the waiting list and closes. START reopens so staff can confirm. */
      const next = stop ? { ...applied, waitingSince: null } : applied;
      let status: ConvStatus | undefined = conv.status, snoozedUntil: Date | null = conv.snoozedUntil ?? null;
      if (m.direction === "in") {
        if (stop) { status = "resolved"; snoozedUntil = null; }
        else if (start || !status || status === "resolved" || status === "snoozed") { status = "open"; snoozedUntil = null; }
      } else if (!next.waitingSince && status !== "resolved" && status !== "snoozed") status = "pending";
      else if (!status) status = next.waitingSince ? "open" : "pending";
      const latest = !old || m.at >= conv.updatedAt, text = m.text || `[${m.kind}]`;
      const lastReadAt = m.direction === "out" && (!conv.lastReadAt || m.at > conv.lastReadAt) ? m.at : conv.lastReadAt ?? null;
      await conversations().updateOne({ _id: conv._id }, { $set: { phone: conv.phone, customerId: c._id, ownerId: conv.ownerId, name: c.name === c.phone && m.name ? m.name : c.name || conv.name, ...next, status, snoozedUntil, lastReadAt, ...(latest && { lastText: text.slice(0, 200), updatedAt: m.at }) } }, { upsert: true, session: s });
      if (stop || start) await customers().updateOne({ _id: c._id }, { $set: { consent: { whatsapp: stop ? "opted-out" : "opted-in", source: stop ? "whatsapp-stop" : "whatsapp-start", at: m.at, by: null } } }, { session: s });
      const _id = new ObjectId(); await messages().insertOne({ _id, conversationId: conv._id, waId: m.waId, direction: m.direction, kind: m.kind, text: m.text.slice(0, 8000), mediaKey: null, ...(m.mediaId && { mediaId: m.mediaId }), status: m.direction === "in" ? "received" : "sent", error: null, by: m.direction === "out" ? "WhatsApp app" : null, at: m.at }, { session: s });
      let lead = await leads().findOne({ customerId: c._id, stage: { $in: [...OPEN] } }, { session: s, sort: { createdAt: -1 } }), made = null; const answered = m.direction === "out" && !next.waitingSince && !!lead?.waitingSince;
      if (!lead && m.direction === "in" && !stop && !start) {
        const no = m.text.match(/LSC-\d{4}-\d{5,}/)?.[0], known = await col<Order>("orders").findOne({ customerId: c._id, ...(no ? { no } : { status: { $in: ["New", "Confirmed", "Preparing"] } }) }, { session: s });
        if (!known) { made = lead = await insertLead({ contact: { name: m.name || c.name || m.phone, phone: c.phone }, source: "whatsapp", summary: text.slice(0, 120), at: m.at }, s); if (c.ownerId) await leads().updateOne({ _id: lead._id }, { $set: { ownerId: c.ownerId, assignedAt: now } }, { session: s }); }
      }
      if (lead && !answered) await leads().updateOne({ _id: lead._id }, { $set: { waitingSince: next.waitingSince, updatedAt: now } }, { session: s });
      if (stop || start) await log({ customerId: c._id, leadId: lead?._id, kind: "note", title: stop ? "Customer replied STOP: WhatsApp marketing opted out" : "Customer replied START: WhatsApp opted in", text: m.text.slice(0, 300), at: m.at }, s);
      else if (m.direction === "in" && !made) await log({ customerId: c._id, leadId: lead?._id, kind: "message-in", title: `${m.name || c.name} wrote on WhatsApp`, text: text.slice(0, 300), at: m.at }, s);
      return { id: String(_id), conv: String(conv._id), made, lead, answered, owner: conv.ownerId ?? c.ownerId, waiting: !!next.waitingSince && !conv.waitingSince, customerId: String(c._id), isNewCustomer: !existed, stop, start }; 
    });
    if (r.made && !r.owner) await announce(r.made); else if (r.waiting && r.owner) await notify([r.owner], `${m.name || m.phone}: ${m.text.slice(0, 80)}`, `/admin/inbox/${r.conv}/`);
    if (r.answered && r.lead) await markReplied(r.lead._id, "WhatsApp app", m.text.slice(0, 300));
    /* Automations run after the message commits, never inside the transaction and never on
       STOP/START. Dynamic import avoids a conversations <-> automations cycle. */
    if (m.direction === "in" && !r.stop && !r.start) later("Automation failed", async () => {
      const { runAutomations } = await import("./automations");
      await runAutomations({ trigger: "inbound-keyword", eventId: m.waId, conversationId: r.conv, customerId: r.customerId, leadId: r.lead ? String(r.lead._id) : undefined, text: m.text, source: "whatsapp" });
      if (r.isNewCustomer) await runAutomations({ trigger: "new-contact", eventId: `customer:${r.customerId}`, customerId: r.customerId, conversationId: r.conv, source: "whatsapp" });
      if (r.made) await runAutomations({ trigger: "new-lead", eventId: `lead:${r.made._id}`, leadId: String(r.made._id), customerId: r.customerId, conversationId: r.conv, source: "whatsapp" });
    });
    return { fresh: true, messageId: r.id }; 
  } catch (e) { if ((e as { code?: number }).code === 11000 && (await messages().findOne({ waId: m.waId }))) return { fresh: false }; throw e; }
}
const RANK = { sending: 0, failed: 1, sent: 1, delivered: 2, read: 3, received: 4 } as const;
/** Delivery ticks may arrive out of order, so a status never moves backwards. Broadcast counts are
    read back from messages.broadcastId by the broadcast code; this only saves the tick. */
export async function saveStatus(waId: string, status: "sent" | "delivered" | "read" | "failed", error: string | null) {
  const m = await messages().findOne({ waId }); if (!m || m.direction !== "out" || (status !== "failed" && RANK[status] <= RANK[m.status])) return;
  await messages().updateOne({ _id: m._id, status: m.status }, { $set: { status, error } });
}
/** Records an answer we sent. If the customer wrote again meanwhile, the row is read once more, so their new message never loses its place on the waiting list. */
export async function markSent(id: ObjectId, at: Date, set: Partial<Conversation>) {
  for (let i = 0; i < 4; i++) {
    const c = await conversations().findOne({ _id: id }); if (!c) return;
    const r = await conversations().updateOne({ _id: id, lastInboundAt: c.lastInboundAt }, { $set: { ...applyMessage(c, { direction: "out", at }), ...set, updatedAt: at } }); if (r.matchedCount) return;
  }
}
/** Staff clears a chat that needs no answer. Who did it stays in the history. */
export async function noReplyNeeded(id: string, by: string) { const c = await conversations().findOneAndUpdate({ _id: new ObjectId(id) }, { $set: { waitingSince: null, status: "resolved" as const, snoozedUntil: null, lastReadAt: new Date() } }); if (!c) throw new Error("Chat not found"); await leads().updateMany({ customerId: c.customerId }, { $set: { waitingSince: null } }); await log({ customerId: c.customerId, kind: "note", title: `${by} marked: no reply needed` }); }
export async function markConversationRead(id: string) { await conversations().updateOne({ _id: new ObjectId(id) }, { $set: { lastReadAt: new Date() } }); }
/** Internal notes live in the thread for staff only. They are never sent, and they deliberately
    touch neither lastText, waitingSince nor updatedAt, so they cannot hide or revive a wait. */
export async function addInternalNote(conversationId: string, by: string, text: string) {
  const c = await conversations().findOne({ _id: new ObjectId(conversationId) }); if (!c) throw new Error("Chat not found");
  const _id = new ObjectId(), at = new Date();
  await messages().insertOne({ _id, conversationId: c._id, waId: null, direction: "out", kind: "note", text: text.slice(0, 4000), mediaKey: null, status: "sent", error: null, by, at, internal: true });
  await log({ customerId: c.customerId, kind: "note", title: `${by} added an internal note`, text: text.slice(0, 1000), by, at });
  return String(_id);
}
