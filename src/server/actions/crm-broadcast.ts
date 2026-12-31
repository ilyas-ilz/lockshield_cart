"use server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { EMIRATES } from "@/core/crm";
import { normalizeTags } from "@/core/crm-plus";
import { fromDay, pastDueError } from "@/core/dates";
import { cancelBroadcast, createBroadcast, processDueBroadcasts, queueBroadcast } from "../repos/broadcasts";
import { later } from "../later";
import { act, audit, slow, type Result } from "../staff";
type P = Result | null;
const str = (f: FormData, k: string, n = 500) => String(f.get(k) ?? "").trim().slice(0, n);
const oid = (s: string) => { if (!/^[a-f0-9]{24}$/.test(s)) throw new Error("Group message not found"); return new ObjectId(s); };

export const createBroadcastAction = async (_: P, f: FormData) => act(["hr"], async (s) => {
  const mode = z.enum(["draft", "schedule", "send"]).parse(f.get("mode") || "draft");
  const name = str(f, "name", 100); if (name.length < 2) throw new Error("Give the group message a name");
  const category = z.enum(["marketing", "utility", "authentication", "service"]).parse(f.get("category") || "marketing");
  const emirate = z.union([z.literal(""), z.enum(EMIRATES)]).parse(str(f, "emirate"));
  const ownerRaw = str(f, "owner", 60);
  const ownerId = ownerRaw === "any" || ownerRaw === "" ? "" : ownerRaw === "none" ? null : ownerRaw;
  let scheduledAt: Date | null = null;
  if (mode === "schedule") {
    scheduledAt = fromDay(str(f, "date"), str(f, "time") || "09:00");
    if (!scheduledAt) throw new Error("Choose the day and time to send");
    const past = pastDueError(scheduledAt); if (past) throw new Error(past);
  }
  if (mode !== "draft") await slow("broadcast", 10, 60, s);
  const key = str(f, "key", 60), b = await createBroadcast({ ...(/^[\w-]{16,60}$/.test(key) && { key }), name, templateName: str(f, "template", 120), category, vars: f.getAll("v").map((v) => String(v).slice(0, 500)), segment: { tags: normalizeTags(str(f, "tags", 300)), emirate, ownerId }, scheduledAt, by: s.name });
  await audit(s, mode === "send" ? "Sent a group message" : mode === "schedule" ? "Planned a group message" : "Saved a group message draft", String(b._id), { name, template: b.templateName, category, audience: b.total, estimateFils: b.estimateFils });
  if (mode === "send") {
    /* Sending starts after this answer. If it stops half-way, the 15-minute job carries on, so nobody has to press Send again. */
    if (b.status === "draft") { await queueBroadcast(b._id); later("Broadcast failed", () => processDueBroadcasts()); }
    return { msg: `Sending to ${b.total} ${b.total === 1 ? "customer" : "customers"}, in small batches`, href: `/admin/broadcasts/${b._id}/` };
  }
  return { msg: mode === "schedule" ? `Planned for ${b.total} ${b.total === 1 ? "customer" : "customers"}` : "Draft saved", href: `/admin/broadcasts/${b._id}/` };
});
export const sendBroadcastAction = async (id: string, _: P, _f: FormData) => act(["hr"], async (s) => {
  await slow("broadcast", 10, 60, s);
  const b = await queueBroadcast(oid(id));
  await audit(s, "Sent a group message", id, { name: b.name, audience: b.total });
  later("Broadcast failed", () => processDueBroadcasts());
  return `Sending to ${b.total} ${b.total === 1 ? "customer" : "customers"}, in small batches`;
});
export const cancelBroadcastAction = async (id: string, _: P, _f: FormData) => act(["hr"], async (s) => {
  const n = await cancelBroadcast(oid(id));
  await audit(s, "Cancelled a group message", id, { unsentCancelled: n });
  return n ? `Cancelled. ${n} unsent ${n === 1 ? "message" : "messages"} will not go.` : "Group message cancelled";
});
