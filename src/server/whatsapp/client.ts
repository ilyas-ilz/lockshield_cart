import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import sharp from "sharp";
import { canReplyFreely } from "@/core/conversation";
import { env } from "@/env";
import type { Conversation, Message } from "../crm-types";
import { getObject, putObject } from "../media";
import { conversations, markSent, messages } from "../repos/conversations";
import { markReplied } from "../repos/leads";
import { customers, leads, upsertCustomer } from "../repos/people";
import { looksLike } from "../upload";
const API = "https://graph.facebook.com/v24.0";
export const waReady = () => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID);
const auth = () => ({ Authorization: `Bearer ${env.WHATSAPP_TOKEN}` });
export type SendOpts = { broadcastId?: ObjectId | string | null; automationId?: ObjectId | string | null };
export type SendResult = { messageId: string; waId: string; conversationId: string };
const oidOrNull = (v: ObjectId | string | null | undefined) => (v ? (typeof v === "string" ? new ObjectId(v) : v) : null);

/** The message is saved before Meta is called. After an unclear answer it is never sent again by itself. */
async function post(c: Conversation, m: Message, payload: Record<string, unknown>, lastText: string): Promise<SendResult> {
  let r: Response, j: { messages?: { id: string }[]; error?: { error_user_msg?: string; message?: string } };
  try { r = await fetch(`${API}/${env.WHATSAPP_PHONE_ID}/messages`, { method: "POST", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: c.phone.slice(1), ...payload }), signal: AbortSignal.timeout(15_000) }); j = await r.json().catch(() => ({})); }
  catch { await messages().updateOne({ _id: m._id }, { $set: { error: "No answer from WhatsApp" } }); throw new Error("WhatsApp did not answer. Check the chat on your phone before sending again."); }
  if (!r.ok || !j.messages?.[0]?.id) { const error = String(j.error?.error_user_msg ?? j.error?.message ?? "Refused").slice(0, 300); await messages().updateOne({ _id: m._id }, { $set: { status: "failed", error } }); throw new Error(`WhatsApp refused the message: ${error}`); }
  const waId = j.messages[0].id;
  await messages().updateOne({ _id: m._id }, { $set: { status: "sent", waId } });
  await markSent(c._id, m.at, { lastText: lastText.slice(0, 200), status: "pending", snoozedUntil: null, lastReadAt: m.at });
  const l = await leads().findOne({ customerId: c.customerId, stage: { $in: ["New", "Contacted", "Quoted"] } }, { sort: { createdAt: -1 } }); if (l) await markReplied(l._id, m.by ?? "Staff", lastText.slice(0, 300));
  return { messageId: String(m._id), waId, conversationId: String(c._id) };
}
/** The last gate before anything leaves: a customer who replied STOP gets nothing, whichever screen or rule asked. */
async function notStopped(c: Conversation) { if (await customers().findOne({ _id: c.customerId, "consent.whatsapp": "opted-out" }, { projection: { _id: 1 } })) throw new Error("This customer replied STOP. Do not message them until they reply START."); }
async function sendTo(c: Conversation, by: string, text: string, payload: Record<string, unknown>, free: boolean, extra: Partial<Message> = {}): Promise<SendResult> {
  if (!waReady()) throw new Error("WhatsApp is not connected yet. Use the WhatsApp button to reply from your phone.");
  if (free && !canReplyFreely(c, new Date())) throw new Error("The customer last wrote more than 24 hours ago. Choose an approved template.");
  await notStopped(c);
  const m: Message = { _id: new ObjectId(), conversationId: c._id, waId: null, direction: "out", kind: free ? "text" : "template", text, mediaKey: null, status: "sending", error: null, by, at: new Date(), ...extra };
  await messages().insertOne(m);
  return post(c, m, payload, text);
}
async function send(conversationId: string, by: string, text: string, payload: Record<string, unknown>, free: boolean, extra: Partial<Message> = {}) {
  const c = await conversations().findOne({ _id: new ObjectId(conversationId) }); if (!c) throw new Error("Chat not found");
  return sendTo(c, by, text, payload, free, extra);
}
export const sendText = (id: string, by: string, text: string, opts: SendOpts = {}) =>
  send(id, by, text, { type: "text", text: { body: text, preview_url: false } }, true, { broadcastId: oidOrNull(opts.broadcastId), automationId: oidOrNull(opts.automationId) });

/* ---- Templates, including header text/media and dynamic buttons ---- */
export type TemplateButton = { index: number; type: string; text: string; url: string | null; vars: number };
export type Template = { name: string; language: string; body: string; vars: number; category: string; footer: string; header: { format: string; text: string; vars: number } | null; buttons: TemplateButton[] };
/** Body-only callers keep passing string[]. Full form: header text blanks, a public https header
    media link, and one value per dynamic button (URL suffix, copy code, or quick-reply payload). */
export type TemplateVars = { body?: string[]; header?: string[]; headerMediaLink?: string; headerMediaName?: string; buttons?: string[] };
type RawComponent = { type?: string; format?: string; text?: string; buttons?: { type?: string; text?: string; url?: string }[] };
const blanks = (t: string) => new Set(t.match(/\{\{\d+\}\}/g) ?? []).size;
export async function templates(): Promise<Template[]> {
  if (!waReady() || !env.WHATSAPP_BUSINESS_ID) return [];
  try {
    const r = await fetch(`${API}/${env.WHATSAPP_BUSINESS_ID}/message_templates?status=APPROVED&limit=250`, { headers: auth(), next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
    const j = (await r.json()) as { data?: { name: string; language: string; category?: string; components?: RawComponent[] }[] };
    return (j.data ?? []).map((t) => {
      const comps = t.components ?? [], body = comps.find((c) => c.type === "BODY")?.text ?? "", head = comps.find((c) => c.type === "HEADER"), foot = comps.find((c) => c.type === "FOOTER")?.text ?? "";
      const buttons = (comps.find((c) => c.type === "BUTTONS")?.buttons ?? []).map((b, index): TemplateButton => ({ index, type: String(b.type ?? ""), text: String(b.text ?? ""), url: b.url ?? null, vars: b.type === "URL" ? blanks(b.url ?? "") : b.type === "COPY_CODE" ? 1 : 0 }));
      return { name: t.name, language: t.language, body, vars: blanks(body), category: String(t.category ?? ""), footer: foot, header: head ? { format: String(head.format ?? "TEXT"), text: String(head.text ?? ""), vars: blanks(head.text ?? "") } : null, buttons };
    });
  } catch { return []; }
}
/** Broadcasts and automations fill only the blanks in the text. Templates that also need a file, heading or button value are sent from a chat. */
export const plainTemplate = (t: Template) => (!t.header || (t.header.format === "TEXT" && !t.header.vars)) && t.buttons.every((b) => !b.vars);
function templatePayload(t: Template, given: string[] | TemplateVars) {
  const v: TemplateVars = Array.isArray(given) ? { body: given } : given;
  const body = v.body ?? [], head = v.header ?? [], btns = v.buttons ?? [], dynamic = t.buttons.filter((b) => b.vars > 0);
  if (body.length < t.vars || body.slice(0, t.vars).some((x) => !x.trim())) throw new Error("Fill in every blank of the template");
  if (t.header?.format === "TEXT" && t.header.vars && (head.length < t.header.vars || head.slice(0, t.header.vars).some((x) => !x.trim()))) throw new Error("Fill in the template heading blank");
  if (btns.length < dynamic.length || btns.slice(0, dynamic.length).some((x) => !x.trim())) throw new Error("Fill in every button blank of the template");
  const fill = (text: string, vals: string[]) => text.replace(/\{\{(\d+)\}\}/g, (_, n: string) => vals[Number(n) - 1] ?? "");
  const components: Record<string, unknown>[] = [];
  let headerText = "";
  if (t.header?.format === "TEXT" && t.header.vars) { components.push({ type: "header", parameters: head.slice(0, t.header.vars).map((text) => ({ type: "text", text })) }); headerText = fill(t.header.text, head); }
  else if (t.header && ["IMAGE", "DOCUMENT", "VIDEO"].includes(t.header.format)) {
    const link = (v.headerMediaLink ?? "").trim(), kind = t.header.format.toLowerCase();
    let url: URL; try { url = new URL(link); } catch { throw new Error("This template needs a public https link for its header file"); }
    if (url.protocol !== "https:" || /^(localhost|127\.|10\.|192\.168\.)/.test(url.hostname)) throw new Error("This template needs a public https link for its header file");
    components.push({ type: "header", parameters: [{ type: kind, [kind]: { link, ...(kind === "document" && v.headerMediaName ? { filename: v.headerMediaName.slice(0, 120) } : {}) } }] });
    headerText = `[${kind}]`;
  } else if (t.header?.text) headerText = t.header.text;
  if (t.vars) components.push({ type: "body", parameters: body.slice(0, t.vars).map((text) => ({ type: "text", text })) });
  dynamic.forEach((b, i) => {
    const value = btns[i]!.trim();
    if (b.type === "URL") components.push({ type: "button", sub_type: "url", index: String(b.index), parameters: [{ type: "text", text: value }] });
    else if (b.type === "COPY_CODE") components.push({ type: "button", sub_type: "copy_code", index: String(b.index), parameters: [{ type: "coupon_code", coupon_code: value }] });
    else components.push({ type: "button", sub_type: "quick_reply", index: String(b.index), parameters: [{ type: "payload", payload: value }] });
  });
  const shown = [headerText, fill(t.body, body), t.footer, ...t.buttons.map((b) => `[${b.text}]`)].filter(Boolean).join("\n");
  return { shown, payload: { type: "template", template: { name: t.name, language: { code: t.language }, ...(components.length && { components }) } } };
}
async function sendTemplateToConv(c: Conversation, by: string, name: string, vars: string[] | TemplateVars, opts: SendOpts) {
  const t = (await templates()).find((x) => x.name === name); if (!t) throw new Error("Choose a template");
  const { shown, payload } = templatePayload(t, vars);
  return sendTo(c, by, shown, payload, false, { templateName: t.name, broadcastId: oidOrNull(opts.broadcastId), automationId: oidOrNull(opts.automationId) });
}
export async function sendTemplate(id: string, by: string, name: string, vars: string[] | TemplateVars = [], opts: SendOpts = {}) {
  const c = await conversations().findOne({ _id: new ObjectId(id) }); if (!c) throw new Error("Chat not found");
  return sendTemplateToConv(c, by, name, vars, opts);
}
/** For broadcasts/automations: finds or starts the chat for a phone number, then sends a template.
    The caller must already have checked consent (opted-in) and ownership; this only sends.
    Returns { messageId, waId, conversationId }; the saved message carries broadcastId/automationId. */
export async function sendTemplateToPhone(phone: string, by: string, name: string, vars: string[] | TemplateVars = [], opts: SendOpts = {}): Promise<SendResult> {
  if (!/^\+\d{7,15}$/.test(phone)) throw new Error("Enter a full phone number");
  const customer = await upsertCustomer({ name: phone, phone });
  let c = await conversations().findOne({ phone: customer.phone });
  if (!c) {
    c = { _id: new ObjectId(), phone: customer.phone, name: customer.name, customerId: customer._id, ownerId: customer.ownerId, lastText: "", lastInboundAt: null, lastOutboundAt: null, waitingSince: null, updatedAt: new Date(), status: "pending", priority: "normal", tags: [] };
    try { await conversations().insertOne(c); } catch { c = (await conversations().findOne({ phone: customer.phone })) ?? c; }
  }
  return sendTemplateToConv(c, by, name, vars, opts);
}

/* ---- Outbound media: JPG/PNG/WebP photo or PDF, stored private, uploaded to Meta ---- */
/** The hosting accepts requests up to 4.5 MB, so a bigger file would only fail half-way. */
export const MEDIA_LIMITS = { image: 4 * 1024 * 1024, pdf: 4 * 1024 * 1024 } as const;
const MIME_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
export type OutMedia = { buffer: Buffer; mime: string; filename: string; caption?: string };
export function checkOutMedia(m: OutMedia): { ext: string; kind: "image" | "document" } {
  const ext = MIME_EXT[m.mime]; if (!ext) throw new Error("Send a JPG, PNG or WebP photo, or a PDF");
  const kind = m.mime === "application/pdf" ? "document" : "image", limit = kind === "document" ? MEDIA_LIMITS.pdf : MEDIA_LIMITS.image;
  if (!m.buffer.length) throw new Error("That file is empty");
  if (m.buffer.length > limit) throw new Error(kind === "document" ? "That PDF is over 4 MB" : "That photo is over 4 MB");
  if (!looksLike(ext, m.buffer)) throw new Error("That file does not look like the photo or PDF it claims to be");
  return { ext, kind };
}
const safeName = (name: string, ext: string) => (name.replace(/[^\w .()-]+/g, " ").trim().slice(0, 100) || `file.${ext}`);
/** Uploads bytes to Meta and returns the media id. WebP is converted to JPG first: WhatsApp
    photos accept JPG/PNG, while the original WebP stays in private storage. */
export async function uploadMediaToMeta(buffer: Buffer, mime: string, filename: string): Promise<string> {
  if (!waReady()) throw new Error("WhatsApp is not connected yet. Use the WhatsApp button to reply from your phone.");
  let body = buffer, type = mime, name = filename;
  if (mime === "image/webp") { body = await sharp(buffer).rotate().jpeg({ quality: 88 }).toBuffer(); type = "image/jpeg"; name = filename.replace(/\.webp$/i, ".jpg"); }
  const form = new FormData();
  form.set("messaging_product", "whatsapp"); form.set("type", type);
  form.set("file", new Blob([new Uint8Array(body)], { type }), name);
  let r: Response; try { r = await fetch(`${API}/${env.WHATSAPP_PHONE_ID}/media`, { method: "POST", headers: auth(), body: form, signal: AbortSignal.timeout(30_000) }); }
  catch { throw new Error("WhatsApp did not answer while uploading the file. Nothing was sent."); }
  const j = (await r.json().catch(() => ({}))) as { id?: string; error?: { error_user_msg?: string; message?: string } };
  if (!r.ok || !j.id) throw new Error(`WhatsApp refused the file: ${String(j.error?.error_user_msg ?? j.error?.message ?? "Refused").slice(0, 300)}`);
  return j.id;
}
export async function sendMedia(id: string, by: string, media: OutMedia, opts: SendOpts = {}): Promise<SendResult> {
  const c = await conversations().findOne({ _id: new ObjectId(id) }); if (!c) throw new Error("Chat not found");
  if (!waReady()) throw new Error("WhatsApp is not connected yet. Use the WhatsApp button to reply from your phone.");
  if (!canReplyFreely(c, new Date())) throw new Error("The customer last wrote more than 24 hours ago. Choose an approved template.");
  await notStopped(c);
  const { ext, kind } = checkOutMedia(media), caption = (media.caption ?? "").trim().slice(0, 1024), filename = safeName(media.filename, ext);
  const key = `private/chat/${randomBytes(16).toString("hex")}.${ext}`;
  const m: Message = { _id: new ObjectId(), conversationId: c._id, waId: null, direction: "out", kind, text: caption, mediaKey: key, mediaName: filename, mime: media.mime, status: "sending", error: null, by, at: new Date(), broadcastId: oidOrNull(opts.broadcastId), automationId: oidOrNull(opts.automationId) };
  await messages().insertOne(m);
  try {
    await putObject(key, media.buffer, media.mime);
    const mediaId = await uploadMediaToMeta(media.buffer, media.mime, filename);
    const payload = kind === "image"
      ? { type: "image", image: { id: mediaId, ...(caption && { caption }) } }
      : { type: "document", document: { id: mediaId, filename, ...(caption && { caption }) } };
    return await post(c, m, payload, caption || `[${kind}: ${filename}]`);
  } catch (e) {
    await messages().updateOne({ _id: m._id, status: "sending" }, { $set: { status: "failed", error: e instanceof Error ? e.message.slice(0, 300) : "Failed" } });
    throw e;
  }
}
/** Sends a stored product photo with the text as its caption. If the photo cannot be read,
    the same text goes as a plain message instead, so the customer still gets the details. */
export async function sendImageFromKey(id: string, by: string, imageKey: string | null, caption: string): Promise<SendResult> {
  if (imageKey) {
    const buffer = await getObject(`${imageKey}-640.webp`).catch(() => null);
    if (buffer?.length && buffer.length <= MEDIA_LIMITS.image) {
      try { return await sendMedia(id, by, { buffer, mime: "image/webp", filename: "product.webp", caption }); }
      catch (e) { if (!(e instanceof Error) || !/refused the file|does not look/.test(e.message)) throw e; }
    }
  }
  return sendText(id, by, caption);
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf", "audio/ogg": "ogg", "video/mp4": "mp4" };
export async function saveMedia(messageId: string, mediaId: string) {
  if (!env.WHATSAPP_TOKEN || !/^\d+$/.test(mediaId)) return;
  const i = (await (await fetch(`${API}/${mediaId}`, { headers: auth(), signal: AbortSignal.timeout(10_000) })).json()) as { url?: string; file_size?: number; mime_type?: string };
  if (!i.url || !new URL(i.url).hostname.endsWith(".fbsbx.com") || (i.file_size ?? 0) > 25e6) return;
  const f = await fetch(i.url, { headers: auth(), signal: AbortSignal.timeout(20_000) }), mime = String(i.mime_type ?? "").split(";")[0]!; if (!f.ok) return;
  const key = `private/chat/${randomBytes(16).toString("hex")}.${EXT[mime] ?? "bin"}`; await putObject(key, Buffer.from(await f.arrayBuffer()), EXT[mime] ? mime : "application/octet-stream"); await messages().updateOne({ _id: new ObjectId(messageId) }, { $set: { mediaKey: key, mime }, $unset: { mediaId: "" } });
}
/** Files whose first download failed. WhatsApp keeps them for a while, so they are tried again for three days. */
export async function retryMedia(now = new Date()) {
  if (!env.WHATSAPP_TOKEN) return 0; let n = 0;
  for (const m of await messages().find({ mediaId: { $type: "string" }, at: { $gte: new Date(now.getTime() - 3 * 86_400_000), $lt: new Date(now.getTime() - 5 * 60_000) } }, { projection: { mediaId: 1 } }).sort({ at: -1 }).limit(10).toArray())
    await saveMedia(String(m._id), m.mediaId!).then(() => { n++; }, (e) => console.error("Media not saved", (e as Error).message));
  return n;
}
