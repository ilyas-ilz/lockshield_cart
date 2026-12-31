import "server-only";
import { createHmac } from "node:crypto";
import { lookup } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { ObjectId } from "mongodb";
import { ACTION_WORD, CONV_STATUS, PRIORITIES, automationKey, automationMatches, canBroadcast, fillVars, normalizeTags, varNames, windowLeftMs, type AutomationAction, type AutomationEvent, type ConvStatus, type Priority, type Trigger } from "@/core/crm-plus";
import { STAGES, type Stage } from "@/core/crm";
import { dayStart } from "@/core/dates";
import { clampPage } from "@/core/paging";
import { env } from "@/env";
import type { Automation, AutomationRun, Conversation, Customer, Lead, Message, Order } from "../crm-types";
import { col } from "../db";
import { sendWaTemplate, sendWaText } from "./broadcasts";
import { conversations, messages } from "./conversations";
import { assignLead } from "./leads";
import { customers, leads, listStaff, log, notify, staffWith } from "./people";
import { createTask } from "./tasks";
import { plainTemplate, templates } from "../whatsapp/client";
import { sayable } from "../staff";

export const automations = () => col<Automation>("automations");
export const automationRuns = () => col<AutomationRun>("automationRuns");
export const MAX_ACTIONS = 10;
const KEYWORD_PAUSE = 10 * 60_000;

/** Event the coordinator passes in. eventId must be stable for one real event (message waId, lead id + stage, order id + status, waitingSince) so retries never run a rule twice. */
export type AutomationEventInput = {
  trigger: Trigger; eventId: string;
  customerId?: string; leadId?: string; conversationId?: string; orderId?: string;
  text?: string; source?: string; stage?: string; orderStatus?: string; waitingMinutes?: number;
  depth?: number; // 0 = a person/customer caused it; >0 = another automation caused it
};
type Ctx = { customer: Customer | null; lead: Lead | null; conv: Conversation | null; order: Order | null };
const oid = (s?: string) => (s && /^[a-f0-9]{24}$/.test(s) ? new ObjectId(s) : null);

async function context(e: AutomationEventInput, knownConv?: Conversation): Promise<Ctx> {
  // Independent lookups run together instead of one round trip after another; this runs
  // once per event plus once per matched rule in execute(), so serial latency multiplied.
  const [lead, order, conv] = await Promise.all([
    oid(e.leadId) ? leads().findOne({ _id: oid(e.leadId)! }) : null,
    oid(e.orderId) ? col<Order>("orders").findOne({ _id: oid(e.orderId)! }) : null,
    knownConv ?? (oid(e.conversationId) ? conversations().findOne({ _id: oid(e.conversationId)! }) : null),
  ]);
  const customerId = oid(e.customerId) ?? lead?.customerId ?? order?.customerId ?? conv?.customerId ?? null;
  const customer = customerId ? await customers().findOne({ _id: customerId }) : null;
  const [fullConv, fullLead] = await Promise.all([
    conv ?? (customer ? conversations().findOne({ customerId: customer._id }) : null),
    lead ?? (customer ? leads().findOne({ customerId: customer._id, stage: { $in: ["New", "Contacted", "Quoted"] } }, { sort: { createdAt: -1 } }) : null),
  ]);
  return { customer, lead: fullLead, conv: fullConv, order };
}
const subjectOf = (e: AutomationEventInput, c: Ctx) => e.leadId ?? (c.lead ? String(c.lead._id) : undefined) ?? e.customerId ?? (c.customer ? String(c.customer._id) : undefined) ?? e.conversationId ?? e.orderId ?? e.eventId;
function matchEvent(e: AutomationEventInput, c: Ctx): AutomationEvent {
  return { trigger: e.trigger, text: e.text, tags: [...new Set([...(c.customer?.tags ?? []), ...(c.conv?.tags ?? [])])], source: e.source ?? c.lead?.source, stage: e.stage ?? c.lead?.stage, orderStatus: e.orderStatus ?? c.order?.status, waitingMinutes: e.waitingMinutes };
}
/** Dry run for the builder: pure match check, lists what would happen, writes nothing. */
export function dryRunAutomation(rule: Pick<Automation, "enabled" | "trigger" | "keyword" | "noReplyMinutes" | "stage" | "orderStatus" | "conditions" | "actions">, sample: AutomationEvent) {
  const matched = automationMatches({ ...rule, enabled: true }, sample);
  return { matched, would: matched ? rule.actions.slice(0, MAX_ACTIONS).map((a) => `${ACTION_WORD[a.kind].toLowerCase()}${a.waitMinutes ? ` after ${a.waitMinutes} min` : ""}${a.kind === "assign" || !a.value ? "" : ` (${a.value})`}`) : [] };
}

/* ---- Webhook safety: https only, no private/local hosts, signed, short timeout, no redirects. ---- */
/* Two lists: one shared list would read every IPv4 address as an IPv6 one inside ::/3, and refuse them all. */
const PRIVATE4 = new BlockList(), PRIVATE6 = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) PRIVATE4.addSubnet(net, bits, "ipv4");
/* Only 2000::/3 is the public IPv6 internet. The ranges inside it that wrap an IPv4 address could reach a private one, so they are closed too. */
for (const [net, bits] of [["::", 3], ["2001::", 32], ["2002::", 16], ["4000::", 2], ["8000::", 1]] as const) PRIVATE6.addSubnet(net, bits, "ipv6");
export const privateIp = (ip: string) => { const v = isIP(ip); return !v || (v === 6 ? PRIVATE6.check(ip, "ipv6") : PRIVATE4.check(ip, "ipv4")); };
/** Used for the check and again for the connection itself, so an address cannot change its answer in between. */
const publicLookup: LookupFunction = (host, _o, done) => lookup(host, { all: true }, (e, list) => {
  if (e || !list.length) return done(e ?? new Error("not found"), "", 4);
  if (list.some((a) => privateIp(a.address))) return done(new Error("private"), "", 4);
  if ((_o as { all?: boolean }).all) (done as (e: null, l: typeof list) => void)(null, list); else done(null, list[0]!.address, list[0]!.family);
});
export async function checkWebhookUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("Webhook address is not a real web address"); }
  if (u.protocol !== "https:" || u.username || u.password) throw new Error("Webhook address must start with https://");
  if (u.port) throw new Error("Webhook address cannot use a special port");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host.includes(".") && !isIP(host) || /\.(local|internal|localhost)$/.test(host) || (isIP(host) && privateIp(host))) throw new Error("Webhook address cannot point to a private or local computer");
  if (!isIP(host)) await new Promise<void>((ok, no) => publicLookup(host, {}, (e) => (e ? no(new Error(e.message === "private" ? "Webhook address resolves to a private computer, so it was refused" : "Webhook address was not found. Check the spelling.")) : ok())));
  return u;
}
/** Never follows redirects and never reads the answer beyond its status. */
const postJson = (u: URL, headers: Record<string, string>, body: string) => new Promise<number>((ok, no) => {
  const r = request(u, { method: "POST", headers: { ...headers, "Content-Length": String(Buffer.byteLength(body)) }, lookup: publicLookup, signal: AbortSignal.timeout(8_000) }, (a) => { a.destroy(); ok(a.statusCode ?? 0); });
  r.on("error", () => no(new Error("Webhook address did not answer"))); r.end(body);
});
async function fireWebhook(rule: Automation, e: AutomationEventInput, c: Ctx, url: string) {
  const u = await checkWebhookUrl(url);
  // No phone, name or message body leaves the shop: ids and event facts only.
  const body = JSON.stringify({ automation: rule.name, automationId: String(rule._id), trigger: e.trigger, eventId: e.eventId, customerId: c.customer ? String(c.customer._id) : null, leadId: c.lead ? String(c.lead._id) : null, orderId: c.order ? String(c.order._id) : null, stage: e.stage ?? c.lead?.stage ?? null, orderStatus: e.orderStatus ?? c.order?.status ?? null, source: e.source ?? c.lead?.source ?? null, at: new Date().toISOString() });
  const headers: Record<string, string> = { "Content-Type": "application/json", "X-LockShield-Event": e.trigger };
  if (env.CRM_WEBHOOK_SECRET) headers["X-LockShield-Signature"] = "sha256=" + createHmac("sha256", env.CRM_WEBHOOK_SECRET).update(body).digest("hex");
  const status = await postJson(u, headers, body);
  if (status < 200 || status > 299) throw new Error(`Webhook answered ${status}`);
  return `webhook ${status}${env.CRM_WEBHOOK_SECRET ? " (signed)" : " (unsigned: CRM_WEBHOOK_SECRET not set)"}`;
}

async function ownerOrHr(c: Ctx): Promise<string | null> {
  return c.lead?.ownerId ?? c.conv?.ownerId ?? c.customer?.ownerId ?? (await staffWith("hr", "admin"))[0]?.id ?? null;
}
async function runAction(rule: Automation, e: AutomationEventInput, c: Ctx, a: AutomationAction, runKey: string, index: number): Promise<string> {
  const vars = { name: c.customer?.name ?? c.lead?.name ?? "", company: c.customer?.company ?? c.lead?.company ?? "", phone: c.customer?.phone ?? c.lead?.phone ?? "", staff: "Lock Shield Cart" };
  const value = fillVars(a.value, vars).trim(), noGap = (t: string) => { const k = varNames(t)[0]; if (k) throw new Error(`skipped: no ${k} saved for this customer, so the message would have a gap`); };
  switch (a.kind) {
    case "assign": {
      const who = (await listStaff()).find((s) => s.id === a.value && s.roles.some((r) => ["sales", "hr", "admin"].includes(r)));
      if (!who) throw new Error("assign: that staff member cannot receive work");
      if (c.lead) { const r = await assignLead(String(c.lead._id), who.id, `Automation: ${rule.name}`, c.lead.ownerId); if (!r.ok) throw new Error("assign: the owner changed at the same time"); }
      else if (c.customer) { await customers().updateOne({ _id: c.customer._id }, { $set: { ownerId: who.id } }); await conversations().updateMany({ customerId: c.customer._id }, { $set: { ownerId: who.id } }); }
      else throw new Error("assign: no enquiry or customer here");
      return `assigned to ${who.name}`;
    }
    case "tag": {
      const tags = normalizeTags(a.value); if (!tags.length) throw new Error("tag: write a tag");
      if (c.customer) await customers().updateOne({ _id: c.customer._id }, { $addToSet: { tags: { $each: tags } } });
      if (c.conv) await conversations().updateOne({ _id: c.conv._id }, { $addToSet: { tags: { $each: tags } } });
      if (!c.customer && !c.conv) throw new Error("tag: no customer or chat on this event");
      return `tagged ${tags.join(", ")}`;
    }
    case "status": {
      if ((STAGES as readonly string[]).includes(a.value) && c.lead) { await leads().updateOne({ _id: c.lead._id }, { $set: { stage: a.value as Stage, updatedAt: new Date(), ...((a.value === "Won" || a.value === "Lost") && { waitingSince: null, followUpAt: null }) } }); if (c.customer) await log({ customerId: c.customer._id, leadId: c.lead._id, kind: "stage", title: `Automatic action "${rule.name}" moved this to ${a.value}` }); return `enquiry stage ${a.value}`; }
      if (!(CONV_STATUS as readonly string[]).includes(a.value) || !c.conv) throw new Error("status: choose open, pending, resolved, snoozed, or a stage of an enquiry");
      const status = a.value as ConvStatus;
      await conversations().updateOne({ _id: c.conv._id }, { $set: { status, snoozedUntil: status === "snoozed" ? new Date(Date.now() + 3600_000) : null, ...(status === "resolved" && { waitingSince: null }) } });
      return `chat ${status}`;
    }
    case "priority": {
      if (!(PRIORITIES as readonly string[]).includes(a.value) || !c.conv) throw new Error("priority: choose low, normal, high or urgent, on a chat event");
      await conversations().updateOne({ _id: c.conv._id }, { $set: { priority: a.value as Priority } });
      return `priority ${a.value}`;
    }
    case "note": {
      if (!value) throw new Error("note: write the note");
      if (c.customer) await log({ customerId: c.customer._id, leadId: c.lead?._id ?? null, kind: "note", title: `Automation: ${rule.name}`, text: value });
      if (c.conv) { const m: Message = { _id: new ObjectId(), conversationId: c.conv._id, waId: null, direction: "out", kind: "note", text: value, mediaKey: null, status: "sent", error: null, by: `Automation: ${rule.name}`, at: new Date(), internal: true, automationId: rule._id }; await messages().insertOne(m); }
      if (!c.customer && !c.conv) throw new Error("note: no customer or chat on this event");
      return "note added";
    }
    case "task": {
      const assigneeId = await ownerOrHr(c); if (!assigneeId) throw new Error("task: nobody to give it to");
      await createTask({ title: (value || rule.name).slice(0, 140), assigneeId, dueAt: new Date(Date.now() + 86_400_000), link: c.lead ? { type: "lead", id: String(c.lead._id), label: (c.lead.company || c.lead.name).slice(0, 80) } : null, note: `Made by the automatic action "${rule.name}"` }, { id: assigneeId, name: `Automation: ${rule.name}` });
      await notify([assigneeId], `Automatic task: ${(value || rule.name).slice(0, 100)}`, "/admin/tasks/", `auto-task:${runKey}:${index}`);
      return "task created";
    }
    case "reminder": {
      const minutes = /^\d+$/.test(a.value.trim()) ? Number(a.value.trim()) : null;
      if (minutes !== null && c.lead) await leads().updateOne({ _id: c.lead._id }, { $set: { followUpAt: new Date(Date.now() + minutes * 60_000), updatedAt: new Date() } });
      const who = await ownerOrHr(c);
      if (who) await notify([who], (minutes !== null ? `Automatic reminder: ${c.lead?.name ?? c.customer?.name ?? "customer"}` : value || `Automation: ${rule.name}`).slice(0, 140), c.lead ? `/admin/leads/${c.lead._id}/` : c.conv ? `/admin/inbox/${c.conv._id}/` : "/admin/automations/", `auto:${runKey}:${index}`);
      return minutes !== null ? `follow-up in ${minutes} min` : "reminder sent";
    }
    case "quick-reply": {
      if (!c.customer || !c.conv) throw new Error("quick-reply: no chat on this event");
      if (!windowLeftMs(c.conv.lastInboundAt)) throw new Error("quick-reply skipped: outside the 24-hour window (use a template)");
      if (!value) throw new Error("quick-reply: write the message"); noGap(value);
      await sendWaText({ customer: c.customer, conv: c.conv, by: `Automation: ${rule.name}`, text: value.slice(0, 4000), automationId: rule._id });
      return "quick reply sent";
    }
    case "template": {
      if (!c.customer) throw new Error("template: no customer on this event");
      // Template category is not exposed by templates(), so every automation template needs clear opt-in.
      if (!canBroadcast(c.customer)) throw new Error("template skipped: customer has not opted in");
      const [name, ...rest] = a.value.split("|").map((x) => x.trim());
      const t = (await templates()).find((x) => x.name === name);
      if (!t) throw new Error("template: not an approved template");
      if (!plainTemplate(t)) throw new Error("template: this one needs a picture, file or button value, which an automatic action cannot fill in");
      const vars2 = Array.from({ length: t.vars }, (_, i) => fillVars(rest[i] ?? "{{name}}", vars)); vars2.forEach(noGap);
      await sendWaTemplate({ customer: c.customer, by: `Automation: ${rule.name}`, templateName: t.name, language: t.language, body: t.body, vars: vars2, automationId: rule._id });
      return `template ${t.name} sent`;
    }
    case "webhook": return fireWebhook(rule, e, c, a.value.trim());
  }
}
async function execute(rule: Automation, e: AutomationEventInput, actions: AutomationAction[], runKey: string) {
  const c = await context(e), results: string[] = [];
  for (const [i, a] of actions.slice(0, MAX_ACTIONS).entries()) {
    try { results.push(await runAction(rule, e, c, a, runKey, i)); }
    catch (err) { if (!sayable(err)) console.error("Automation action failed", err); results.push(`${a.kind} failed: ${sayable(err) ? err.message : "something went wrong"}`.slice(0, 220)); }
  }
  return results;
}

/** Runs every enabled rule matching one event. Safe to call twice with the same eventId. */
export async function runAutomations(e: AutomationEventInput, pre?: { rules?: Automation[]; conv?: Conversation }): Promise<{ matched: number; ran: number; scheduled: number; skipped: number }> {
  const out = { matched: 0, ran: 0, scheduled: 0, skipped: 0 };
  if ((e.depth ?? 0) > 2) return out; // loop guard: automations never chain deeper than this
  // Cron callers may pass the rules/chat they already fetched, instead of refetching per chat.
  const rules = pre?.rules ?? await automations().find({ enabled: true, trigger: e.trigger }).limit(100).toArray();
  if (!rules.length) return out;
  const c = await context(e, pre?.conv), subject = subjectOf(e, c), probe = matchEvent(e, c);
  // Loop guard in one query for all rules, not one findOne per matched rule. Runs inserted
  // by earlier rules in this same call carry other automationIds, so this cannot miss a hit.
  const ranToday = (e.depth ?? 0) > 0
    ? new Set((await automationRuns().distinct("automationId", { automationId: { $in: rules.map((r) => r._id) }, subject, at: { $gte: dayStart() }, status: { $in: ["running", "done", "scheduled"] } })).map(String))
    : null;
  /* A customer can repeat a keyword all day, and messages can cost money. The same rule answers the same person again only after a pause: 10 minutes, or the next day when it sends a paid template. */
  const answered = e.trigger === "inbound-keyword" && !ranToday
    ? await automationRuns().find({ automationId: { $in: rules.map((r) => r._id) }, subject, at: { $gte: new Date(Math.min(+dayStart(), Date.now() - KEYWORD_PAUSE)) }, status: { $in: ["running", "done", "scheduled"] } }, { projection: { automationId: 1, at: 1 } }).toArray() : [];
  const tooSoon = (rule: Automation) => answered.some((r) => r.automationId.equals(rule._id) && r.at >= (rule.actions.some((a) => a.kind === "template") ? dayStart() : new Date(Date.now() - KEYWORD_PAUSE)));
  const touched: ObjectId[] = [];
  try {
  for (const rule of rules) {
    if (!automationMatches(rule, probe)) continue;
    out.matched++;
    // Loop guard: an automation-caused event never re-runs the same rule for the same subject on the same day.
    if (ranToday?.has(String(rule._id)) || tooSoon(rule)) { out.skipped++; continue; }
    const key = automationKey(String(rule._id), subject, e.eventId);
    const immediate = rule.actions.filter((a) => !(a.waitMinutes && a.waitMinutes > 0));
    const waits = [...new Set(rule.actions.filter((a) => a.waitMinutes && a.waitMinutes > 0).map((a) => a.waitMinutes!))];
    if (immediate.length) {
      try { await automationRuns().insertOne({ _id: new ObjectId(), automationId: rule._id, key, subject, eventId: e.eventId, detail: "Running…", status: "running", runAt: null, at: new Date() }); }
      catch (err) { if ((err as { code?: number }).code === 11000) { out.skipped++; continue; } throw err; }
      const results = await execute(rule, e, immediate, key);
      const failed = results.length > 0 && results.every((r) => r.includes("failed:") || r.includes("skipped:"));
      await automationRuns().updateOne({ key }, { $set: { detail: results.join("; ").slice(0, 1000), status: failed ? "failed" : "done" } });
      out.ran++;
    }
    for (const wait of waits) {
      const wkey = `${key}:wait:${wait}`;
      const payload = { event: { ...e, ...(e.text && { text: e.text.slice(0, 500) }) }, actions: rule.actions.filter((a) => a.waitMinutes === wait) };
      try {
        await automationRuns().insertOne({ _id: new ObjectId(), automationId: rule._id, key: wkey, subject, eventId: e.eventId, detail: "Waiting to run", payload, status: "scheduled", runAt: new Date(Date.now() + wait * 60_000), at: new Date() });
        out.scheduled++;
      } catch (err) { if ((err as { code?: number }).code !== 11000) throw err; out.skipped++; }
    }
    touched.push(rule._id);
  }
  } finally {
    // One bulkWrite for every rule that ran, flushed even if a later rule throws.
    if (touched.length) await automations().bulkWrite(touched.map((_id) => ({ updateOne: { filter: { _id }, update: { $set: { lastRunAt: new Date() }, $inc: { runs: 1 } } } })), { ordered: false }).catch(() => {});
  }
  return out;
}
/** Cron worker for waited actions. Claiming flips status first, so two cron runs never execute the same wait twice. */
export async function processScheduledAutomations(now = new Date(), limit = 20) {
  const out = { ran: 0, failed: 0 };
  /* A run that was cut off is reported as failed instead of looking finished. */
  await automationRuns().updateMany({ status: "running", at: { $lt: new Date(now.getTime() - 10 * 60_000) } }, { $set: { status: "failed", detail: "Stopped before it finished. Check what was done by hand." } });
  for (let i = 0; i < limit; i++) {
    const run = await automationRuns().findOneAndUpdate({ status: "scheduled", runAt: { $lte: now } }, { $set: { status: "running", at: now } }, { sort: { runAt: 1 }, returnDocument: "after" });
    if (!run) break;
    try {
      const payload = (run.payload ?? JSON.parse(run.detail)) as { event: AutomationEventInput; actions: AutomationAction[] };
      const rule = await automations().findOne({ _id: run.automationId });
      if (!rule || !rule.enabled) { await automationRuns().updateOne({ _id: run._id }, { $set: { status: "skipped", detail: "Rule was switched off or deleted before the wait finished" } }); continue; }
      const results = await execute(rule, { ...payload.event, depth: (payload.event.depth ?? 0) + 1 }, payload.actions, run.key);
      await automationRuns().updateOne({ _id: run._id }, { $set: { status: "done", detail: results.join("; ").slice(0, 1000) }, $unset: { payload: "" } });
      out.ran++;
    } catch (err) {
      console.error("Waited automation failed", err);
      await automationRuns().updateOne({ _id: run._id }, { $set: { status: "failed", detail: "Waited actions could not run" } });
      out.failed++;
    }
  }
  return out;
}
/** Cron trigger: chats still waiting past a rule's limit. eventId carries waitingSince, so each wait fires once. */
export async function processNoReplyAutomations(now = new Date()) {
  const rules = await automations().find({ enabled: true, trigger: "no-reply" }).limit(20).toArray();
  if (!rules.length) return { checked: 0, matched: 0, ran: 0, scheduled: 0, skipped: 0 };
  const out = { checked: 0, matched: 0, ran: 0, scheduled: 0, skipped: 0 };
  for (const rule of rules) {
    /* Newest waits first and handled ones skipped, so a long queue of old chats never hides the ones that just passed the limit. */
    const late = await conversations().find({ waitingSince: { $lte: new Date(now.getTime() - (rule.noReplyMinutes || 30) * 60_000) }, status: { $ne: "resolved" }, $nor: [{ status: "snoozed", snoozedUntil: { $gt: now } }] }).sort({ waitingSince: -1 }).limit(500).toArray();
    const event = (c: Conversation) => `no-reply:${c._id}:${c.waitingSince!.getTime()}`, seen = new Set(await automationRuns().distinct("eventId", { automationId: rule._id, eventId: { $in: late.map(event) } })), waiting = late.filter((c) => !seen.has(event(c))).slice(0, 100);
    out.checked += waiting.length;
    for (const conv of waiting) {
      // Reuse the rule and chat row already fetched.
      const r = await runAutomations({ trigger: "no-reply", eventId: event(conv), conversationId: String(conv._id), customerId: String(conv.customerId), waitingMinutes: Math.floor((now.getTime() - conv.waitingSince!.getTime()) / 60_000) }, { rules: [rule], conv });
      out.matched += r.matched; out.ran += r.ran; out.scheduled += r.scheduled; out.skipped += r.skipped;
    }
  }
  return out;
}

/* ---- CRUD for the builder ---- */
export const listAutomations = () => automations().find({}).sort({ createdAt: -1 }).limit(100).toArray();
export const getAutomation = (id: string) => (oid(id) ? automations().findOne({ _id: oid(id)! }) : null);
export async function listRuns(page: number, per: number) {
  const total = await automationRuns().countDocuments({});
  const kept = clampPage(page, total, per);
  const items = await automationRuns().find({}).sort({ at: -1, _id: -1 }).project<Omit<AutomationRun, "payload">>({ payload: 0 }).skip(kept.skip).limit(per).toArray();
  const rules = await automations().find({ _id: { $in: items.map((r) => r.automationId) } }, { projection: { name: 1 } }).toArray();
  const names = new Map(rules.map((r) => [String(r._id), r.name]));
  return { items: items.map((r) => ({ ...r, ruleName: names.get(String(r.automationId)) ?? "Deleted rule", detail: r.status === "scheduled" ? "Waiting to run" : r.detail })), total, page: kept.page, pages: kept.pages, per };
}
export type AutomationInput = Omit<Automation, "_id" | "by" | "createdAt" | "updatedAt" | "lastRunAt" | "runs">;
export async function saveAutomation(id: string | null, i: AutomationInput, by: string) {
  if (!i.actions.length) throw new Error("Add at least one action");
  if (i.actions.length > MAX_ACTIONS) throw new Error(`At most ${MAX_ACTIONS} actions per rule`);
  await Promise.all(i.actions.filter((a) => a.kind === "webhook").map((a) => checkWebhookUrl(a.value.trim())));
  const now = new Date();
  if (id) {
    const r = await automations().updateOne({ _id: oid(id) ?? new ObjectId() }, { $set: { ...i, updatedAt: now } });
    if (!r.matchedCount) throw new Error("Automatic action not found");
    return id;
  }
  const _id = new ObjectId();
  await automations().insertOne({ _id, ...i, by, createdAt: now, updatedAt: now, lastRunAt: null, runs: 0 });
  return String(_id);
}
export async function setAutomationEnabled(id: string, enabled: boolean) {
  const r = await automations().updateOne({ _id: oid(id) ?? new ObjectId() }, { $set: { enabled, updatedAt: new Date() } });
  if (!r.matchedCount) throw new Error("Automatic action not found");
  if (!enabled) await automationRuns().updateMany({ automationId: oid(id)!, status: "scheduled" }, { $set: { status: "skipped", detail: "Rule switched off before the wait finished" } });
}
export async function deleteAutomation(id: string) {
  const r = await automations().deleteOne({ _id: oid(id) ?? new ObjectId() });
  if (!r.deletedCount) throw new Error("Automatic action not found");
  await automationRuns().updateMany({ automationId: oid(id)!, status: "scheduled" }, { $set: { status: "skipped", detail: "Rule deleted before the wait finished" } });
}
