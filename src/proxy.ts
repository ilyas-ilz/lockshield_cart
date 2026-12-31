import { NextResponse, type NextRequest } from "next/server";
import { csp } from "@/core/csp";
import { bare, endOf } from "@/core/redirects";
import { imageUrl } from "@/core/media-url";
import { counter, visitorKey } from "@/core/visitor";
import { env, isLiveDomain } from "@/env";
import { col } from "@/server/db";
let map = new Map<string, string>(), until = 0, loading: Promise<void> | null = null;
/** The list is small, so each server keeps it in memory and refreshes it twice a minute. If the database is away, the last list stays in use. */
async function list() { if (Date.now() > until) { loading ??= col<{ _id: string; to: string }>("redirects").find({}, { projection: { to: 1 } }).toArray().then((l) => { map = new Map(l.map((r) => [r._id, r.to])); until = Date.now() + 25_000; }, () => { until = Date.now() + 5_000; }).finally(() => { loading = null; }); await Promise.race([loading, new Promise((r) => setTimeout(r, 1500))]); } return map; }
/** Old photo addresses still arrive from Google Images. */
async function photo(path: string) { const file = path.replace(/-\d+x\d+(?=\.[a-z]+$)/i, ""), p = await col<any>("products").findOne({ "sourceImages.src": { $in: ["https://www.lockshieldcart.com" + file, "https://lockshieldcart.com" + file, "https://www.lockshieldcart.com" + path] } }, { projection: { images: 1, sourceImages: 1 } }); if (!p?.images?.length) return null; const i = p.sourceImages.findIndex((s: { src: string }) => s.src.endsWith(file)); return imageUrl((p.images[i] ?? p.images[0]).key, 1200); }
/** Staff pages are made fresh for every visit, so each one can carry a new secret mark. Scripts without the mark do not run. */
function guarded(req: NextRequest) {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(18))).toString("base64"), policy = csp({ nonce, dev: process.env.NODE_ENV === "development", https: env.SITE_URL.startsWith("https://"), media: env.NEXT_PUBLIC_MEDIA_BASE_URL || env.MEDIA_BASE_URL, storage: env.R2_ENDPOINT });
  const h = new Headers(req.headers); h.set("Content-Security-Policy", policy); const r = NextResponse.next({ request: { headers: h } }); r.headers.set("Content-Security-Policy", policy); r.headers.set("X-Robots-Tag", "noindex, nofollow"); return r;
}
/** Nobody gets an endless supply of pages. Lists, orders and quotations are worked out fresh for each visit, so they have the lower limit. A person never comes near these numbers. */
const FRESH = /^\/(shop|product-category|order|quote|api)(\/|$)/, all = counter(900, 60_000), fresh = counter(150, 60_000), staffPages = counter(900, 60_000);
function tooFast(req: NextRequest, path: string) {
  if (/^\/api\/(whatsapp|cron)\//.test(path)) return false; /* these prove who they are with a signature or a secret */
  const who = visitorKey(req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local");
  return /^\/admin(\/|$)/.test(path) ? !staffPages(who) : !all(who) || (FRESH.test(path) && !fresh(who));
}
/** Every old or untidy address reaches its page in one permanent step. */
export async function proxy(req: NextRequest) {
  const u = req.nextUrl, path = u.pathname, pass = () => { const r = NextResponse.next(); if (!isLiveDomain) r.headers.set("X-Robots-Tag", "noindex, nofollow"); return r; }, go = (to: string, keep = true, away = false) => { const t = new URL(to, req.url); if (!away && t.host !== new URL(req.url).host) return pass(); if (keep) u.searchParams.forEach((v, k) => { if (k !== "_rsc" && !t.searchParams.has(k)) t.searchParams.set(k, v); }); return NextResponse.redirect(t, 301); };
  if (tooFast(req, path)) return new NextResponse("Too many requests. Please wait a minute and try again.", { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  const staff = /^\/(admin|preview)(\/|$)/.test(path); try { decodeURI(path); } catch { return new NextResponse("This address cannot be read", { status: 400 }); }
  if (req.method !== "GET" && req.method !== "HEAD") return staff ? guarded(req) : pass();
  if (/^\/api(\/|$)/.test(path)) return pass();
  if (/^\/(admin|preview|order|quote)(\/|$)/.test(path)) return !path.endsWith("/") ? go(path + "/") : staff ? guarded(req) : pass();
  if (path.startsWith("/wp-content/uploads/")) { const to = await photo(decodeURI(path)).catch(() => null); return to ? go(to, false, true) : pass(); /* away: photo may live on the public media address, another host */ }
  if (path === "/" && u.searchParams.has("s")) return go(`/shop/?q=${encodeURIComponent(u.searchParams.get("s")!.slice(0, 80))}`, false);
  const m = await list(), key = bare(path); if (key && m.has(key)) { const to = endOf(`/${key}/`, m); if (to && bare(to) !== key) return go(to, true, true); }
  if (/(^|\/)feed$/.test(key)) return go(`/${key.replace(/\/?feed$/, "")}${key === "feed" ? "blog/" : "/"}`, false); if (/^author\//.test(key)) return go("/about-us/", false); if (/^category\//.test(key)) return go("/blog/", false);
  if (!path.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(path)) return go(path + "/");
  return pass();
}
export const config = { matcher: ["/((?!_next/|media/|pwa/|.*\\.(?:js|css|png|ico|svg|webp|woff2|webmanifest|html|txt)$).*)", "/wp-content/uploads/:path*"] };
