"use server";
import { z } from "zod";
import { ACTION_KINDS, TRIGGERS, type AutomationAction } from "@/core/crm-plus";
import { deleteAutomation, dryRunAutomation, saveAutomation, setAutomationEnabled, type AutomationInput } from "../repos/automations";
import { act, audit, type Result } from "../staff";
type P = Result | null;
const str = (f: FormData, k: string, n = 1000) => String(f.get(k) ?? "").trim().slice(0, n);

function readRule(f: FormData): AutomationInput {
  const kinds = f.getAll("kind"), values = f.getAll("value"), waits = f.getAll("wait");
  const actions: AutomationAction[] = kinds.map((k, i) => ({
    kind: z.enum(ACTION_KINDS).parse(String(k)),
    value: String(values[i] ?? "").trim().slice(0, 1000),
    waitMinutes: Math.min(43_200, Math.max(0, Math.round(Number(waits[i]) || 0))) || undefined,
  }));
  const trigger = z.enum(TRIGGERS).parse(f.get("trigger"));
  const keyword = str(f, "keyword", 80);
  if (trigger === "inbound-keyword" && !keyword) throw new Error("Write the word or phrase that starts this rule");
  if (!actions.length) throw new Error("Add at least one step");
  actions.forEach((a, i) => { if (!a.value && a.kind !== "task") throw new Error(`Step ${i + 1} is empty. Fill it in or remove it.`); });
  return {
    name: (() => { const n = str(f, "name", 100); if (n.length < 2) throw new Error("Give it a name"); return n; })(),
    enabled: f.get("enabled") === "on",
    trigger, keyword,
    noReplyMinutes: Math.min(10_080, Math.max(1, Math.round(Number(f.get("noReplyMinutes")) || 30))),
    stage: str(f, "stage", 40), orderStatus: str(f, "orderStatus", 40),
    conditions: { tag: str(f, "condTag", 40), source: str(f, "condSource", 40), stage: str(f, "condStage", 40) },
    actions,
  };
}
export const saveAutomationAction = async (id: string | null, _: P, f: FormData) => act(["hr"], async (s) => {
  const rule = readRule(f);
  if (f.get("mode") === "dry") {
    const r = dryRunAutomation(rule, { trigger: rule.trigger, text: str(f, "sampleText", 500), tags: str(f, "sampleTags", 200).split(",").map((t) => t.trim().toLowerCase()).filter(Boolean), source: str(f, "sampleSource", 40) || undefined, stage: str(f, "sampleStage", 40) || rule.stage || undefined, orderStatus: str(f, "sampleOrderStatus", 40) || rule.orderStatus || undefined, waitingMinutes: Number(f.get("sampleWaiting")) || rule.noReplyMinutes });
    return r.matched ? `This example starts it: ${r.would.join("; ")}. Nothing was changed.` : "This example does not start it. Nothing was changed.";
  }
  const saved = await saveAutomation(id, rule, s.name);
  await audit(s, id ? "Changed an automatic action" : "Created an automatic action", saved, { name: rule.name, trigger: rule.trigger, actions: rule.actions.map((a) => a.kind), enabled: rule.enabled });
  return { msg: id ? "Changes saved" : "Automatic action saved", href: "/admin/automations/" };
});
export const toggleAutomationAction = async (id: string, enabled: boolean, _: P, _f: FormData) => act(["hr"], async (s) => {
  enabled = enabled === true; await setAutomationEnabled(id, enabled);
  await audit(s, enabled ? "Switched an automatic action on" : "Switched an automatic action off", id);
  return enabled ? "Switched on" : "Switched off. Steps that were waiting are cancelled.";
});
export const deleteAutomationAction = async (id: string, _: P, _f: FormData) => act(["hr"], async (s) => {
  await deleteAutomation(id);
  await audit(s, "Deleted an automatic action", id);
  return "Deleted";
});
