import { env } from "@/env";
/** Cloudflare Turnstile. `token` is what its widget put in the page. If Turnstile itself is down, the lead is kept and marked instead of lost. */
export const checkHuman = async (form: FormData) => (form.get("website") ? "bot" as const : checkToken(form.get("cf-turnstile-response")));
export async function checkToken(given: unknown): Promise<"ok" | "unverified" | "bot"> {
  if (!env.TURNSTILE_SECRET_KEY) return "ok";
  const token = String(given ?? "").slice(0, 4096); if (!token) return "unverified";
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token }), signal: AbortSignal.timeout(4000) });
    return ((await r.json()) as { success: boolean }).success ? "ok" : "bot";
  } catch { return "unverified"; }
}
