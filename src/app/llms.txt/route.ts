import { showPhone } from "@/core/whatsapp-link";
import { aed } from "@/core/money";
import { col } from "@/server/db";
import { brands, categories, products } from "@/server/repos/catalog";
import { defaultSettings } from "@/server/default-settings";
import { abs } from "@/server/seo";
import { isHeldBack } from "@/core/indexing";
import type { Article, Settings } from "@/server/types";
export const revalidate = 3600; export const dynamic = "force-static";
/** A short plain summary for AI assistants, made from live data so it is never out of date. */
export async function GET() {
  /* Internal /services/ pages are not promoted here (services live on lockshield.ae;
     final handling is the owner's call — see core/indexing), and neither are test or
     "-2" duplicate guides. */
  const [own, allCats, br, n, guideIds, allGuides] = await Promise.all([col<Settings>("settings").findOne({ _id: "site" }), categories().find({ parentId: 0, count: { $gt: 0 } }).sort({ count: -1 }).toArray(), brands().find({ count: { $gt: 0 } }).sort({ count: -1 }).limit(25).toArray(), products().countDocuments({ hidden: false }), col<Article>("articles").find({ status: "live" }, { projection: { _id: 1 } }).toArray(), col<Article>("articles").find({ status: "live" }, { projection: { title: 1, excerpt: 1 } }).sort({ date: -1 }).limit(40).toArray()]);
  const cats = allCats.filter((c) => c.path !== "services"), live = new Set(guideIds.map((a) => a._id)), guides = allGuides.filter((g) => !isHeldBack(g._id, live)).slice(0, 30);
  const s = own ?? defaultSettings(), l = (t: string, path: string, d = "") => `- [${t}](${abs(path)})${d ? `: ${d.replace(/\s+/g, " ").slice(0, 180)}` : ""}`;
  return new Response([`# ${s.companyName}`, "", `> Online shop for fire alarm, fire fighting and fire safety equipment in Dubai, with delivery across the United Arab Emirates. ${n.toLocaleString("en-US")} products from ${br.length < 25 ? br.length : "more than 25"} brands, plus extinguisher refilling, testing and maintenance.`, "", "## Buying", "", `- Prices are in AED and ${s.pricesIncludeVat ? "include" : "do not include"} ${s.vatBps / 100}% VAT, unless a product page shows a different VAT rate or treatment for that product.`, `- Delivery is free from ${aed(s.freeDeliveryFromFils)}.`, "- Orders are placed on the website and confirmed on WhatsApp. There is no online card payment.", `- Contractors can send a bill of quantities (BOQ) and get one quotation: ${abs("/request-a-quote/")}`, "", "## Contact", "", `- WhatsApp and phone: ${showPhone(s.whatsapp)}`, `- Office: ${showPhone(s.office)}`, `- Email: ${s.email}`, `- Address: ${s.address}`, `- Hours: ${s.hours}`, "", "## Product categories", "", ...cats.map((c) => l(c.name, `/product-category/${c.path}/`, `${c.count} products. ${c.intro}`)), "", "## Services", "", "- Installation, AMC and DCD approval: https://lockshield.ae", "", "## Brands", "", br.map((b) => b.name).join(", "), "", "## Guides", "", ...guides.map((g) => l(g.title, `/${g._id}/`, g.excerpt)), ""].join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
