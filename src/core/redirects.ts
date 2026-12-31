/** Addresses are kept without slashes at the ends, in lower case. */
export const bare = (p: string) => { let x = p.trim().replace(/^https?:\/\/(www\.)?lockshieldcart\.com/i, "").replace(/[?#].*$/, ""); try { x = decodeURIComponent(x); } catch { /* keep as it is */ } return x.replace(/^\/+|\/+$/g, "").toLowerCase(); };
/** Follows a chain to its end, or null when it goes round in circles. */
export function endOf(to: string, map: ReadonlyMap<string, string>): string | null { const seen = new Set<string>(); let cur = to; while (cur.startsWith("/") && map.has(bare(cur))) { const k = bare(cur); if (seen.has(k)) return null; seen.add(k); cur = map.get(k)!; } return cur; }
/** What to save so every old address still arrives in one hop. */
export function planRedirect(from: string, to: string, map: ReadonlyMap<string, string>): Map<string, string> {
  const f = bare(from), out = new Map<string, string>(); if (!f) throw new Error("The home page cannot be redirected"); if (!/^(\/(?![\/\\])|https:\/\/)/.test(to) || /[\u0000-\u001f\\]/.test(to)) throw new Error("The new address must start with / or https://");
  const m = new Map(map); m.set(f, to); const end = endOf(to, m); if (end === null || (end.startsWith("/") && bare(end) === f)) throw new Error("These addresses would send visitors round in circles"); out.set(f, end);
  for (const [k, v] of map) if (k !== f && v.startsWith("/") && bare(v) === f) out.set(k, end); return out;
}
/** First parts of addresses the site itself uses. */
export const RESERVED = new Set(["home", "shop", "blog", "cart", "checkout", "product", "product-category", "product-tag", "brand", "order", "admin", "api", "preview", "quote", "media", "offline", "compare", "sitemaps", "pwa", "wp-admin", "wp-content", "wp-json", "sitemap", "robots", "feed"]);
