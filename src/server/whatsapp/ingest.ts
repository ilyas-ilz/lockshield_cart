import { toE164 } from "@/core/phone";
import { env } from "@/env";
import { saveIncoming, saveStatus, type Incoming } from "../repos/conversations";
const plus = (id: string) => (/^\d{7,15}$/.test(id) ? toE164("+" + id) ?? "+" + id : null);
function bodyOf(m: any): { text: string; mediaId: string | null } {
  const media = m[m.type]; return { text: String(m.text?.body ?? media?.caption ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? (m.type === "location" ? `Location: ${m.location?.latitude}, ${m.location?.longitude}` : m.type === "document" ? media?.filename ?? "" : "")), mediaId: media?.id && ["image", "document", "audio", "video", "sticker"].includes(m.type) ? String(media.id) : null };
}
/** Reads Meta's webhook body. Unknown events are skipped, never an error. */
export function readEvents(body: any): { messages: Incoming[]; statuses: { id: string; status: any; error: string | null }[] } {
  const messages: Incoming[] = [], statuses: { id: string; status: any; error: string | null }[] = [];
  for (const e of body?.entry ?? []) for (const c of e?.changes ?? []) { const v = c?.value ?? {}, to = v.metadata?.phone_number_id; /* Only our own number: one Meta app can serve several. */ if (to && env.WHATSAPP_PHONE_ID && String(to) !== env.WHATSAPP_PHONE_ID) continue; const names = new Map<string, string>((v.contacts ?? []).map((x: any) => [x.wa_id, x.profile?.name ?? ""]));
    for (const [list, direction] of [[v.messages, "in"], [v.message_echoes, "out"]] as const) for (const m of list ?? []) { const who = String(direction === "in" ? m.from : m.to), phone = plus(who), at = new Date(Number(m.timestamp) * 1000); if (!phone || !m.id || m.type === "reaction" || Number.isNaN(at.getTime())) continue; const b = bodyOf(m); messages.push({ waId: String(m.id), phone, name: direction === "in" ? names.get(who) ?? "" : "", direction, at, kind: String(m.type ?? "unknown"), ...b }); }
    for (const s of v.statuses ?? []) if (["sent", "delivered", "read", "failed"].includes(s?.status) && s.id) statuses.push({ id: String(s.id), status: s.status, error: s.errors?.[0]?.title ?? null }); }
  return { messages, statuses };
}
export async function ingest(body: unknown) { const e = readEvents(body), media: { messageId: string; mediaId: string }[] = []; for (const m of e.messages.sort((a, b) => a.at.getTime() - b.at.getTime())) { const r = await saveIncoming(m); if (r.fresh && r.messageId && m.mediaId) media.push({ messageId: r.messageId, mediaId: m.mediaId }); } for (const s of e.statuses) await saveStatus(s.id, s.status, s.error); return media; }
