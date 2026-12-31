"use server";
import { z } from "zod";
import { Attribution } from "@/core/attribution";
import { EMIRATES } from "@/core/crm";
import { toE164 } from "@/core/phone";
import { waLink } from "@/core/whatsapp-link";
import { getSettings } from "../cached";
import { checkHuman } from "../human";
import { getObject, uploadLink } from "../media";
import { scoreSpam } from "@/core/spam";
import { col } from "../db";
import { allow, allowIdentity, userAgent } from "../rate-limit";
import { createLead } from "../repos/leads";
import { later } from "../later";
import { extOf, FILE_TYPES, looksLike, MAX_FILE, newTicket, readTicket } from "../upload";

export type FormState = { ok?: true; wa?: string; error?: string; fields?: Record<string, string> };
const short = (n: number) => z.string().trim().max(n).default("");
const Input = z.object({ kind: z.enum(["quote", "message", "service"]), name: z.string().trim().min(2, "Enter your name").max(100), phone: z.string().trim().transform((s, c) => toE164(s) ?? (c.addIssue({ code: "custom", message: "Enter a mobile number we can call, like 050 123 4567" }), z.NEVER)), email: z.union([z.literal(""), z.email("This email address looks wrong")]).default(""), company: short(120), emirate: z.union([z.literal(""), z.enum(EMIRATES)]).default(""), message: short(4000), ticket: z.string().max(400).default(""), fileName: short(150), about: short(200), from: z.string().max(3000).default(""), key: z.string().regex(/^[a-z0-9-]{16,64}$/i), elapsed: z.coerce.number().min(0).max(86_400_000).optional() });
export async function sendEnquiry(_: FormState, form: FormData): Promise<FormState> {
  if (form.get("company-fax-2") || form.get("website")) return { error: "We could not check this form. Please send it again or use WhatsApp." };
  const r = Input.safeParse(Object.fromEntries([...form].filter(([, v]) => typeof v === "string")));
  if (!r.success) return { fields: Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])), error: "Please check the marked fields." };
  const d = r.data, s0 = await getSettings();
  /* Idempotent retry first: a lost response must return the same enquiry even
     though its single-use Turnstile token is now spent. Phone must match. */
  const old = await col<any>("leads").findOne({ key: d.key }, { projection: { phone: 1, summary: 1 } });
  if (old) return old.phone === d.phone ? { ok: true, wa: waLink(s0.whatsapp, `Hello Lock Shield Cart, this is ${d.name}. I just sent a request on your website: ${old.summary}`) } : { error: "This form was already sent. Please reload the page." };
  if (!(await allow("enquiry", 8, 10)) || !(await allowIdentity("enquiry-phone", 6, 1440, d.phone)) || (d.email && !(await allowIdentity("enquiry-email", 6, 1440, d.email)))) return { error: "Too many messages from this connection. Please use WhatsApp or try again later." };
  const human = await checkHuman(form, d.kind, d.key); if (human === "bot") return { error: "We could not check this form. Please send it again or use WhatsApp." };
  if (human === "unverified" && (!(await allow("enquiry-unchecked", 3, 60)) || !(await allow("enquiry-unchecked-all", 40, 60, "all")))) return { error: "We could not check this form. Please reload the page and try again, or use WhatsApp." };
  let fileKey: string | null = null;
  if (d.ticket) { fileKey = readTicket(d.ticket, d.key); const b = fileKey && (await getObject(fileKey)); if (!b || b.length > MAX_FILE || !looksLike(extOf(fileKey!), b)) return { error: "The file did not arrive. Please choose it again." };
    if (await col<any>("leads").findOne({ fileKey }, { projection: { _id: 1 } })) return { error: "That file was already sent. Please choose it again." }; }
  if (d.kind !== "service" && !d.message && !fileKey) return { fields: { message: d.kind === "quote" ? "Write what you need or add a file" : "Write your message" }, error: "Please check the marked fields." };
  const source = d.kind === "service" ? "service" : d.kind === "message" ? "contact" : fileKey ? "boq" : "quote";
  let from: unknown = {}; try { from = JSON.parse(d.from || "{}"); } catch { /* visit details are optional */ }
  const summary = d.about || d.message.split("\n")[0]!.slice(0, 90) || (fileKey ? `Sent ${d.fileName || "a file"}` : "Service request");
  const spam = scoreSpam({ human, name: d.name, company: d.company, email: d.email, message: d.message, elapsed: d.elapsed, userAgent: await userAgent(), hasFile: !!fileKey });
  const made = await createLead({ contact: { name: d.name, phone: d.phone, email: d.email, company: d.company, emirate: d.emirate }, source, summary, message: d.message, attribution: Attribution.parse(from), fileKey, fileName: fileKey ? d.fileName : null, key: d.key, spam });
  if (!made.repeat && !spam.held) later("Enquiry email failed", async () => { const { emailNewEnquiry } = await import("../order-email"); await emailNewEnquiry({ lead: made.lead, kindLabel: d.kind === "quote" ? "Quote" : d.kind === "service" ? "Service" : "Message", email: d.email, message: d.message }); });
  return { ok: true, wa: waLink(s0.whatsapp, `Hello Lock Shield Cart, this is ${d.name}. I just sent a request on your website: ${summary}`) };
}
export async function startUpload(name: string, size: number, key?: string): Promise<{ error: string } | { ticket: string; url: string; type: string }> {
  if (typeof name !== "string") return { error: "Choose the file again" }; const ext = extOf(name), type = FILE_TYPES[ext]; if (!type) return { error: "Use a PDF, Excel, CSV or photo file" };
  if (!Number.isInteger(size) || size < 1 || size > MAX_FILE) return { error: "The file is larger than 15 MB" };
  if (!(await allow("upload", 8, 10)) || !(await allow("upload-all", 60, 60, "all"))) return { error: "Too many files. Please try again in 10 minutes" };
  const made = newTicket(ext, typeof key === "string" ? key.slice(0, 64) : undefined), link = await uploadLink(made.key, size, type); const ticket = made.ticket;
  return { ticket, url: link ?? `/api/upload/?ticket=${encodeURIComponent(ticket)}`, type };
}
