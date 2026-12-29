import { z } from "zod";
const s = z.string().trim().max(300).optional().catch(undefined);
export const Attribution = z.object({ page: s, landing: s, referrer: s, source: s, medium: s, campaign: s, term: s }).catch({});
export type Attribution = z.infer<typeof Attribution>;
/** Plain words for staff: where this visitor came from. */
export function cameFrom(a: Attribution) {
  if (a.source) return [a.source, a.campaign].filter(Boolean).join(", ");
  try { const h = new URL(a.referrer ?? "").hostname.replace(/^www\./, ""); return /google\./.test(h) ? "Google search" : /bing\./.test(h) ? "Bing search" : /chatgpt|openai/.test(h) ? "ChatGPT" : /perplexity/.test(h) ? "Perplexity" : /instagram|facebook/.test(h) ? "Facebook or Instagram" : h; } catch { return "Direct visit"; }
}
