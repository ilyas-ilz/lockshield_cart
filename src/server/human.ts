import { env } from "@/env";
import { visitor } from "./rate-limit";
/** Cloudflare Turnstile. If it is half-configured or down in production the
    submission is "unverified" (capped + spam-scored), never silently trusted. */
export const checkHuman = async (form: FormData, action = "enquiry", key?: string) => (form.get("company-fax-2") || form.get("website") ? "bot" as const : checkToken(form.get("cf-turnstile-response"), action, key));
export async function checkToken(given: unknown, action = "enquiry", key?: string): Promise<"ok" | "unverified" | "bot"> {
  if (!env.TURNSTILE_SECRET_KEY) { if (process.env.NODE_ENV === "production") console.error("Turnstile secret missing: forms are unverified"); return process.env.NODE_ENV === "production" ? "unverified" : "ok"; }
  const token = String(given ?? "").slice(0, 4096); if (!token) return "unverified";
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: await visitor() });
    if (key) body.set("idempotency_key", key.slice(0, 64));
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(4000) });
    const j = (await r.json()) as { success: boolean; hostname?: string; action?: string; "error-codes"?: string[] };
    if (!j.success) { const codes = j["error-codes"] ?? []; console.error("Turnstile rejected", { action, codes }); return codes.some((c) => c.startsWith("invalid-input-secret") || c.startsWith("missing-input-secret")) ? "unverified" : "bot"; }
    const host = (() => { try { return new URL(env.SITE_URL).hostname; } catch { return ""; } })();
    if (j.hostname && host && j.hostname !== host && !(process.env.NODE_ENV !== "production" && j.hostname === "localhost")) { console.error("Turnstile hostname mismatch", { action }); return "bot"; }
    if (j.action && j.action !== action) return "bot";
    return "ok";
  } catch { return "unverified"; }
}
