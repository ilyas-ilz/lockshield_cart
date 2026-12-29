import { env } from "@/env";
/** Cloudflare Turnstile. If Turnstile itself is down, the lead is kept and marked instead of lost. */
export async function checkHuman(form: FormData): Promise<"ok" | "unverified" | "bot"> {
  if (form.get("website")) return "bot";
  if (!env.TURNSTILE_SECRET_KEY) return "ok";
  const token = String(form.get("cf-turnstile-response") ?? ""); if (!token) return "unverified";
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }), signal: AbortSignal.timeout(4000) });
    return ((await r.json()) as { success: boolean }).success ? "ok" : "bot";
  } catch { return "unverified"; }
}
