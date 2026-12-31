/** Pure CRM helpers shared by inbox, contacts, broadcasts and automations. No database or secrets here. */
export const CONV_STATUS = ["open", "pending", "resolved", "snoozed"] as const;
export type ConvStatus = (typeof CONV_STATUS)[number];
/** The words staff see for a chat's state. */
export const CONV_WORD: Record<ConvStatus, string> = { open: "Open", pending: "Customer to answer", resolved: "Finished", snoozed: "Put off" };
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const CONSENT = ["unknown", "opted-in", "opted-out"] as const;
export type ConsentState = (typeof CONSENT)[number];
export type Consent = { whatsapp: ConsentState; source: string; at: Date | null; by: string | null };
export const DEFAULT_CONSENT: Consent = { whatsapp: "unknown", source: "", at: null, by: null };

/** Tags are stored one way everywhere: lower case, spaces become hyphens, duplicates removed. */
export function normalizeTags(input: string | readonly string[] | null | undefined): string[] {
  const raw = Array.isArray(input) ? input : String(input ?? "").split(/[,;\n]/);
  return [...new Set(raw.map((t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32)).filter(Boolean))].slice(0, 20);
}
export const tagKey = (label: string) => normalizeTags([label])[0] ?? "";
export const fieldKey = (label: string) => label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

/** Quick replies and templates use {{name}}, {{company}}, {{phone}}, {{staff}} style blanks. Unknown blanks stay visible so staff notice them. */
export function fillVars(text: string, vars: Record<string, string | number | null | undefined>): string {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (whole, key: string) => {
    const v = vars[key] ?? vars[key.toLowerCase()];
    return v === undefined || v === null || v === "" ? whole : String(v);
  });
}
export const varNames = (text: string) => [...new Set([...text.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)].map((m) => m[1]!.toLowerCase()))];

/** Small RFC4180-style CSV reader: quoted cells, doubled quotes, commas and new lines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}
export function csvObjects(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const all = parseCsv(text); if (!all.length) return { headers: [], rows: [] };
  const headers = all[0]!.map((h) => fieldKey(h));
  return { headers, rows: all.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()]))) };
}
/** Excel formula-injection guard, same rule as the existing export route. */
export function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r\n]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const clampProbability = (n: number) => Math.min(100, Math.max(0, Math.round(Number.isFinite(n) ? n : 0)));
export const weightedFils = (valueFils: number | null | undefined, probability: number | null | undefined) => Math.round(Math.max(0, valueFils ?? 0) * clampProbability(probability ?? 0) / 100);

/** UAE Meta template rates checked 29 Dec 2026, in fils per delivered message. Estimate only: Meta bills the real category and country. */
export const WA_RATES_FILS = { marketing: 21.15, utility: 5.76, authentication: 5.76, service: 5.76 } as const;
export type WaCategory = keyof typeof WA_RATES_FILS;
export const broadcastEstimateFils = (recipients: number, category: WaCategory) => Math.round(Math.max(0, recipients) * WA_RATES_FILS[category]);
/** Broadcasts go only to people who clearly opted in. Unknown is not consent. */
export const canBroadcast = (c: { consent?: Consent | null }) => c.consent?.whatsapp === "opted-in";
export const isStop = (text: string) => /^(stop|unsubscribe|opt[ -]?out|cancel|end|quit)[.!\s]*$/i.test(text.trim());
export const isStart = (text: string) => /^(start|subscribe|opt[ -]?in|unstop)[.!\s]*$/i.test(text.trim());

export type ConvLike = { status?: ConvStatus | null; snoozedUntil?: Date | string | null; waitingSince?: Date | string | null; lastInboundAt?: Date | string | null; lastReadAt?: Date | string | null };
/** Legacy chats have no status: waiting means open, otherwise pending. An expired snooze wakes back to open. */
export function effectiveStatus(c: ConvLike, now = new Date()): ConvStatus {
  if (c.status === "snoozed") return c.snoozedUntil && new Date(c.snoozedUntil) > now ? "snoozed" : "open";
  if (c.status) return c.status;
  return c.waitingSince ? "open" : "pending";
}
export const isUnread = (c: ConvLike) => !!c.lastInboundAt && (!c.lastReadAt || new Date(c.lastInboundAt) > new Date(c.lastReadAt));
export const windowLeftMs = (lastInboundAt: Date | string | null | undefined, now = new Date()) => lastInboundAt ? Math.max(0, 86_400_000 - (now.getTime() - new Date(lastInboundAt).getTime())) : 0;

export type Segment = { tags?: string[]; emirate?: string; ownerId?: string | null; consent?: ConsentState | ""; company?: string };
export type SegmentCustomer = { tags?: string[] | null; emirate?: string; ownerId?: string | null; consent?: Consent | null; company?: string };
export function inSegment(c: SegmentCustomer, s: Segment): boolean {
  const tags = normalizeTags(s.tags ?? []);
  if (tags.length && !tags.every((t) => (c.tags ?? []).includes(t))) return false;
  if (s.emirate && c.emirate !== s.emirate) return false;
  if (s.ownerId !== undefined && s.ownerId !== "" && (c.ownerId ?? null) !== s.ownerId) return false;
  if (s.consent && (c.consent?.whatsapp ?? "unknown") !== s.consent) return false;
  if (s.company && !(c.company ?? "").toLowerCase().includes(s.company.toLowerCase())) return false;
  return true;
}

export const TRIGGERS = ["inbound-keyword", "new-contact", "new-lead", "no-reply", "lead-stage", "order-status"] as const;
export type Trigger = (typeof TRIGGERS)[number];
export const ACTION_KINDS = ["assign", "tag", "status", "priority", "note", "task", "reminder", "quick-reply", "template", "webhook"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];
/** The words staff see for what starts an automatic action, and for what it does. */
export const TRIGGER_WORD: Record<Trigger, string> = { "inbound-keyword": "A customer writes a word on WhatsApp", "new-contact": "A new customer appears", "new-lead": "A new enquiry arrives", "no-reply": "A chat waits too long for an answer", "lead-stage": "An enquiry changes stage", "order-status": "An order changes status" };
export const ACTION_WORD: Record<ActionKind, string> = { assign: "Give it to a colleague", tag: "Add a tag", status: "Change the chat state or enquiry stage", priority: "Change the chat priority", note: "Write a note for staff", task: "Create a task", reminder: "Send a reminder", "quick-reply": "Answer on WhatsApp", template: "Send a WhatsApp template", webhook: "Tell another computer system" };
export const BROADCAST_WORD: Record<string, string> = { draft: "Draft", scheduled: "Planned", sending: "Being sent", sent: "Sent", cancelled: "Cancelled", failed: "Failed", queued: "Waiting to go", delivered: "Delivered", read: "Read", skipped: "Left out" };
export type AutomationAction = { kind: ActionKind; value: string; waitMinutes?: number };
export type AutomationRule = { enabled: boolean; trigger: Trigger; keyword?: string; noReplyMinutes?: number; stage?: string; orderStatus?: string; conditions?: { tag?: string; source?: string; stage?: string }; actions: AutomationAction[] };
export type AutomationEvent = { trigger: Trigger; text?: string; tags?: string[]; source?: string; stage?: string; orderStatus?: string; waitingMinutes?: number };
/** Pure match check used by the runner and the dry-run test button. */
export function automationMatches(rule: AutomationRule, e: AutomationEvent): boolean {
  if (!rule.enabled || rule.trigger !== e.trigger) return false;
  if (rule.trigger === "inbound-keyword") {
    const kw = (rule.keyword ?? "").trim().toLowerCase();
    if (!kw || !(e.text ?? "").toLowerCase().includes(kw)) return false;
  }
  if (rule.trigger === "no-reply" && (e.waitingMinutes ?? 0) < (rule.noReplyMinutes ?? 30)) return false;
  if (rule.trigger === "lead-stage" && rule.stage && e.stage !== rule.stage) return false;
  if (rule.trigger === "order-status" && rule.orderStatus && e.orderStatus !== rule.orderStatus) return false;
  const c = rule.conditions ?? {};
  if (c.tag && !(e.tags ?? []).includes(tagKey(c.tag))) return false;
  if (c.source && e.source !== c.source) return false;
  if (c.stage && e.stage !== c.stage) return false;
  return true;
}
/** One stable key per rule + subject + event, so cron retries and webhook repeats never run twice. */
export const automationKey = (ruleId: string, subjectId: string, eventId: string) => `${ruleId}:${subjectId}:${eventId}`;
