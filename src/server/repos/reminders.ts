import { defaultSettings } from "../default-settings";
import { workMinutes } from "@/core/dates";
import type { Conversation } from "../crm-types";
import { col } from "../db";
import type { Settings } from "../types";
import { processNoReplyAutomations, processScheduledAutomations } from "./automations";
import { processDueBroadcasts } from "./broadcasts";
import { returnSilentLeads } from "./leads";
import { leads, notify, staffWith } from "./people";
import { tasks } from "./tasks";
import { retryMedia } from "../whatsapp/client";
/**
 * Sends one keyed notice per item with bounded concurrency instead of one awaited
 * round trip per item (the scans below can each return 500 rows). Notices are
 * upserted by key, so parallel sends cannot double-alert; a chunk always settles
 * before the first error is rethrown, as the serial loop stopped on error.
 */
async function notifyAll<T>(items: T[], send: (item: T) => Promise<void>): Promise<number> {
  for (let i = 0; i < items.length; i += 20) {
    const settled = await Promise.allSettled(items.slice(i, i + 20).map(send));
    const failed = settled.find((r) => r.status === "rejected");
    if (failed) throw (failed as PromiseRejectedResult).reason;
  }
  return items.length;
}
/** Runs every 15 minutes. Each alert has a key, so running it twice never alerts twice. */
export async function runReminders(now = new Date()) {
  const [settings, staff] = await Promise.all([col<Settings>("settings").findOne({ _id: "site" }), staffWith("hr", "admin")]);
  const s = settings ?? defaultSettings(), hr = staff.map((x) => x.id), done = { followUps: 0, tasks: 0, waiting: 0, returned: 0, carts: 0 }, old = new Date(now.getTime() - 14 * 86_400_000);
  // Projections keep each 500-row scan to the fields the notice actually uses.
  const followUps = await leads().find({ followUpAt: { $lte: now, $gte: old }, ownerId: { $ne: null }, stage: { $in: ["New", "Contacted", "Quoted"] } }, { projection: { name: 1, ownerId: 1, followUpAt: 1 } }).limit(500).toArray();
  done.followUps = await notifyAll(followUps, (l) => notify([l.ownerId!], `Follow up with ${l.name} now`, `/admin/leads/${l._id}/`, `follow:${l._id}:${l.followUpAt!.getTime()}`));
  const dueTasks = await tasks().find({ dueAt: { $lte: now, $gte: old }, status: { $ne: "Done" } }, { projection: { title: 1, assigneeId: 1, dueAt: 1 } }).limit(500).toArray();
  done.tasks = await notifyAll(dueTasks, (t) => notify([t.assigneeId], `Task is due: ${t.title}`.slice(0, 140), `/admin/tasks/${t._id}/`, `task:${t._id}:${t.dueAt!.getTime()}`));
  const slow = { $lte: new Date(now.getTime() - s.replyMinutes * 60_000), $gte: old }, late = (d: Date) => workMinutes(d, now) >= s.replyMinutes;
  const waitingLeads = (await leads().find({ waitingSince: slow, stage: { $nin: ["Lost", "Won"] } }, { projection: { name: 1, ownerId: 1, waitingSince: 1 } }).limit(500).toArray()).filter((l) => late(l.waitingSince!));
  done.waiting += await notifyAll(waitingLeads, (l) => notify(l.ownerId ? [l.ownerId] : hr, `${l.name} is still waiting for a reply`, l.ownerId ? `/admin/leads/${l._id}/` : "/admin/lead-desk/", `wait:${l._id}:${l.waitingSince!.getTime()}`));
  const waitingChats = (await col<Conversation>("conversations").find({ waitingSince: slow, $nor: [{ status: "snoozed", snoozedUntil: { $gt: now } }] }, { projection: { name: 1, phone: 1, ownerId: 1, waitingSince: 1 } }).limit(500).toArray()).filter((c) => late(c.waitingSince!));
  done.waiting += await notifyAll(waitingChats, (c) => notify(c.ownerId ? [c.ownerId] : hr, `${c.name || c.phone} is still waiting on WhatsApp`, `/admin/inbox/${c._id}/`, `chat:${c._id}:${c.waitingSince!.getTime()}`));
  if (s.returnMinutes > 0) done.returned = await returnSilentLeads(s.returnMinutes, now, workMinutes);
  const carts = await col<any>("carts").find({ contacted: null, updatedAt: { $lt: new Date(now.getTime() - 2 * 3600_000), $gte: old } }, { projection: { name: 1, phone: 1 } }).limit(200).toArray();
  done.carts = await notifyAll(carts, (c) => notify(hr, `${c.name || c.phone} left a cart without ordering`, "/admin/carts/", `cart:${c._id}`));
  /* Broadcasts and automations ride the same 15-minute job. A failure in one never stops the reminders above or the others; counts ride along in the return shape. They stay serial: all three can send WhatsApp messages, and consent/24-hour checks belong at send time. */
  const safe = async <T extends object>(label: string, run: () => Promise<T>, zero: T): Promise<T> => { try { return await run(); } catch (e) { console.error(label, (e as Error).message); return zero; } };
  const broadcasts = await safe("Broadcasts failed", () => processDueBroadcasts(now), { started: 0, sent: 0, failed: 0, skipped: 0, blocked: 0 });
  const automations = await safe("Scheduled automations failed", () => processScheduledAutomations(now), { ran: 0, failed: 0 });
  const noReply = await safe("No-reply automations failed", () => processNoReplyAutomations(now), { checked: 0, matched: 0, ran: 0, scheduled: 0, skipped: 0 });
  const media = await safe("Media retry failed", async () => ({ saved: await retryMedia(now) }), { saved: 0 });
  return { ...done, broadcasts, automations, noReply, media };
}
