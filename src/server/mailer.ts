import "server-only";
import { createHash } from "node:crypto";
import { isEmail, smtpConfigured, smtpProblems, smtpSecure, type Mail } from "@/core/email";
import { env } from "@/env";

/** Generic SMTP sending (Vercel/Node). One cached transport per settings fingerprint;
    the fingerprint is a hash, so no secret value is kept in a log or error. */
type Transport = { sendMail: (m: Record<string, unknown>) => Promise<{ messageId?: string; accepted?: unknown[]; rejected?: unknown[] }>; verify: () => Promise<unknown> };
let cached: { key: string; transport: Transport } | null = null;

export const emailReady = () => smtpConfigured(env);
export const emailProblems = () => smtpProblems(env);
function needEmail() {
  const bad = emailProblems();
  if (bad.length) throw new Error(`Email is not connected yet. Missing or wrong: ${bad.join(", ")}. Add them in Settings, Connections.`);
}
async function transport(): Promise<Transport> {
  needEmail();
  const key = createHash("sha256").update([env.SMTP_HOST, env.SMTP_PORT, env.SMTP_USER, env.SMTP_PASS, env.SMTP_FROM, env.SMTP_SECURE ?? ""].join("\0")).digest("hex");
  if (cached?.key === key) return cached.transport;
  const nodemailer = (await import("nodemailer")).default;
  const secure = smtpSecure(env);
  const t = nodemailer.createTransport({
    host: env.SMTP_HOST!.trim(), port: Number(env.SMTP_PORT), secure,
    /* Never send the password over a plain connection: non-465 ports must upgrade via STARTTLS. */
    requireTLS: !secure,
    auth: { user: env.SMTP_USER!.trim(), pass: env.SMTP_PASS! },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
    pool: false,
  }) as unknown as Transport;
  cached = { key, transport: t };
  return t;
}
/** Proves the server accepts our sign-in, without sending anything. */
export async function verifyEmail() {
  try { await (await transport()).verify(); }
  catch (e) { if (e instanceof Error && e.message.startsWith("Email is not connected")) throw e; console.error("SMTP verify failed", { code: (e as { code?: string })?.code, responseCode: (e as { responseCode?: number })?.responseCode }); throw new Error("The email server refused the connection. Check the SMTP host, port and password, then try again."); }
}
export async function sendEmail(to: string, mail: Mail): Promise<{ messageId: string }> {
  needEmail();
  const address = to.trim().toLowerCase();
  if (!isEmail(address)) throw new Error("This email address looks wrong. Fix it on the customer record first.");
  try {
    const r = await (await transport()).sendMail({ from: env.SMTP_FROM!.trim(), to: address, subject: mail.subject, text: mail.text, html: mail.html });
    const accepted = (r.accepted ?? []).map(String), rejected = (r.rejected ?? []).map(String);
    if (rejected.length || (accepted.length && !accepted.some((a) => a.toLowerCase().includes(address)))) throw new Error("rejected");
    return { messageId: String(r.messageId ?? "") };
  } catch (e) {
    if (e instanceof Error && (e.message.startsWith("Email is not connected") || e.message.startsWith("This email address"))) throw e;
    console.error("SMTP send failed", { code: (e as { code?: string })?.code, responseCode: (e as { responseCode?: number })?.responseCode });
    throw new Error("The email could not be sent. Check the SMTP settings in Settings, Connections, then try again.");
  }
}
