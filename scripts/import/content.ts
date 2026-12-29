import { decode } from "he";
import { cleanHtml, text } from "@/core/html";
import { imageUrl } from "@/core/media-url";
import { col } from "@/server/db";
import type { Article } from "@/server/types";
import { fetchImage, pool } from "./images";
import { raw } from "./raw";

/** Company and system pages that are not articles. Everything else with real text at the root is one. */
const NOT_ARTICLES = new Set(["request-a-quote", "services", "blog", "privacy-policy", "about-us", "terms-and-conditions", "refund-and-returns-policy", "order-tracking", "contact", "wishlist", "checkout", "cart", "my-account", "shop", "home", "test"]);
export async function withImages(html: string) {
  const srcs = [...new Set([...html.matchAll(/<img[^>]+?(?:data-src|src)="([^"]+)"/g)].map((m) => m[1]!).filter((s) => !s.startsWith("data:")))], map = new Map<string, string>();
  for (const s of srcs) { const i = await fetchImage(decode(s), ""); if (i) map.set(s, imageUrl(i.key, 1200)); }
  return cleanHtml(html, (s) => map.get(s) ?? map.get(s.replace(/&/g, "&amp;")) ?? null);
}
export async function importArticles() {
  const imported = [...raw<any[]>("posts"), ...raw<any[]>("pages").filter((p) => !NOT_ARTICLES.has(p.slug))], slugs = new Set(imported.map((p) => decodeURIComponent(p.slug)));
  /* WordPress "-2" copies of a slug that also exists, and test pages, are not imported
     again — they are the duplicate/test addresses held back in src/core/indexing.ts. */
  const rows = imported.filter((p) => { const slug = decodeURIComponent(p.slug); return slug !== "test" && !slug.startsWith("test-") && !(/^.+-2$/.test(slug) && slugs.has(slug.slice(0, -2))); }), now = new Date();
  const known = new Set((await col<Article>("articles").find({ "seo.edited": true } as any, { projection: { _id: 1 } }).toArray()).map((a) => a._id));
  await pool(rows, 6, async (p) => {
    const slug = decodeURIComponent(p.slug); if (known.has(slug)) return;
    const y = p.yoast_head_json ?? {}, title = text(p.title.rendered), og = y.og_image?.[0]?.url;
    let html = await withImages(p.content.rendered);
    html = html.replace(new RegExp(`^\\s*<h2>\\s*${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*</h2>`, "i"), "").trim();
    const plain = text(html), image = og ? await fetchImage(og, title) : null;
    await col<Article>("articles").updateOne({ _id: slug }, { $set: { title, html, image, excerpt: (y.description || plain).slice(0, 220), date: new Date(p.date + "+04:00"), modified: new Date(p.modified + "+04:00"), seo: { title: y.title ? decode(y.title).slice(0, 120) : undefined, description: y.description ? decode(y.description).slice(0, 300) : undefined } }, $setOnInsert: { status: "live", faqs: [], review: null, importedAt: now } as any }, { upsert: true });
  });
  // Articles that fight for the same phrase are marked for a person to review; nothing merges by itself.
  const all = await col<Article>("articles").find({}, { projection: { title: 1 } }).toArray();
  const words = (s: string) => new Set(s.toLowerCase().replace(/uae|dubai|the|for|your|and|in|a|to|of|complete|guide|everything|you|need|know/g, " ").match(/[a-z0-9]{3,}/g) ?? []);
  const groups = all.map((a) => { const w = words(a._id.replace(/-/g, " ")); return { id: a._id, like: all.filter((b) => { if (b._id === a._id) return false; const v = words(b._id.replace(/-/g, " ")), same = [...w].filter((x) => v.has(x)).length; return same >= 3 && same / Math.min(w.size, v.size) >= 0.75; }).map((b) => b._id) }; });
  await Promise.all(groups.map((g) => col<Article>("articles").updateOne({ _id: g.id }, { $set: { review: g.like.length ? "Covers nearly the same topic as: " + g.like.slice(0, 4).join(", ") : null } })));
  return { articles: rows.length, review: groups.filter((g) => g.like.length).length };
}
