"use server";
import { z } from "zod";
import { Attribution } from "@/core/attribution";
import { EMIRATES } from "@/core/crm";
import { toE164 } from "@/core/phone";
import { waLink } from "@/core/whatsapp-link";
import { getSettings } from "../cached";
import { checkHuman } from "../human";
import { getObject, uploadLink } from "../media";
import { allow } from "../rate-limit";
import { createLead } from "../repos/leads";
import { extOf, FILE_TYPES, looksLike, MAX_FILE, newTicket, readTicket } from "../upload";

export type FormState = { ok?: true; wa?: string; error?: string; fields?: Record<string, string> };
const short = (n: number) => z.string().trim().max(n).default("");
const Input = z.object({ kind: z.enum(["quote", "message", "service"]), name: z.string().trim().min(2, "Enter your name").max(100), phone: z.string().trim().transform((s, c) => toE164(s) ?? (c.addIssue({ code: "custom", message: "Enter a mobile number we can call, like 050 123 4567" }), z.NEVER)), email: z.union([z.literal(""), z.email("This email address looks wrong")]).default(""), company: short(120), emirate: z.union([z.literal(""), z.enum(EMIRATES)]).default(""), message: short(4000), ticket: z.string().max(400).default(""), fileName: short(150), about: short(200), from: z.string().max(3000).default("") });
export async function sendEnquiry(_: FormState, form: FormData): Promise<FormState> {
  const human = await checkHuman(form); if (human === "bot") return { error: "We could not check this form. Please send it again or use WhatsApp." };
  if (!(await allow("enquiry", 8, 10))) return { error: "Too many messages from this connection. Please use WhatsApp or try again in 10 minutes." };
  /* A real visitor whose browser blocks the check still gets through, but robots without it are soon stopped. */
  if (human === "unverified" && (!(await allow("enquiry-unchecked", 3, 60)) || !(await allow("enquiry-unchecked-all", 40, 60, "all")))) return { error: "We could not check this form. Please reload the page and try again, or use WhatsApp." };
  const r = Input.safeParse(Object.fromEntries([...form].filter(([, v]) => typeof v === "string")));
  if (!r.success) return { fields: Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message])), error: "Please check the marked fields." };
  const d = r.data; let fileKey: string | null = null;
  if (d.ticket) { fileKey = readTicket(d.ticket); const b = fileKey && (await getObject(fileKey)); if (!b || b.length > MAX_FILE || !looksLike(extOf(fileKey!), b)) return { error: "The file did not arrive. Please choose it again." }; }
  if (d.kind !== "service" && !d.message && !fileKey) return { fields: { message: d.kind === "quote" ? "Write what you need or add a file" : "Write your message" }, error: "Please check the marked fields." };
  const source = d.kind === "service" ? "service" : d.kind === "message" ? "contact" : fileKey ? "boq" : "quote";
  let from: unknown = {}; try { from = JSON.parse(d.from || "{}"); } catch { /* visit details are optional */ }
  const summary = d.about || d.message.split("\n")[0]!.slice(0, 90) || (fileKey ? `Sent ${d.fileName || "a file"}` : "Service request");
  await createLead({ contact: { name: d.name, phone: d.phone, email: d.email, company: d.company, emirate: d.emirate }, source, summary, message: d.message + (human === "unverified" ? "\n(Spam check was not available for this form.)" : ""), attribution: Attribution.parse(from), fileKey, fileName: fileKey ? d.fileName : null });
  const s = await getSettings();
  return { ok: true, wa: waLink(s.whatsapp, `Hello Lock Shield Cart, this is ${d.name}. I just sent a request on your website: ${summary}`) };
}
export async function startUpload(name: string, size: number): Promise<{ error: string } | { ticket: string; url: string; type: string }> {
  if (typeof name !== "string") return { error: "Choose the file again" }; const ext = extOf(name), type = FILE_TYPES[ext]; if (!type) return { error: "Use a PDF, Excel, CSV or photo file" };
  if (!Number.isInteger(size) || size < 1 || size > MAX_FILE) return { error: "The file is larger than 15 MB" };
  if (!(await allow("upload", 12, 10))) return { error: "Too many files. Please try again in 10 minutes" };
  const { key, ticket } = newTicket(ext), link = await uploadLink(key, size, type);
  return { ticket, url: link ?? `/api/upload/?ticket=${encodeURIComponent(ticket)}`, type };
}
