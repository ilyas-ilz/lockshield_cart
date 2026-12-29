import "server-only";
import { env, isLiveDomain } from "@/env";
import { blank, countDetail, countStatus, customStageStatus, envStatus, phoneStatus, readinessSummary, testOrderFilter, testOrderReasons, textStatus, trnStatus, type ReadinessItem } from "@/core/readiness";
import { col } from "../db";
import { defaultSettings } from "../default-settings";
import type { Settings } from "../types";
import { categories } from "./catalog";
import { orders } from "./orders";
import { adminProducts } from "./products-admin";

export type PossibleTestOrder = { id: string; no: string; who: string; status: string; createdAt: Date; leadId: string | null; reasons: string[] };

const missingNames = (pairs: [string, unknown][]) => pairs.filter(([, v]) => !v).map(([n]) => n);
const envDetail = (missing: string[], doneNote: string) =>
  missing.length ? `Not set yet: ${missing.join(", ")}. Set the names in Vercel (Production), then redeploy. Values are never shown here.` : doneNote;

/** Category intro/FAQ gaps in one aggregation. FAQs count only when a question and an
    answer are both written; an empty intro (or whitespace) counts as missing. */
async function categoryGaps() {
  const [row] = await categories().aggregate<{ total: number; noIntro: number; noFaqs: number }>([{ $group: { _id: null,
    total: { $sum: 1 },
    noIntro: { $sum: { $cond: [{ $regexMatch: { input: { $ifNull: ["$intro", ""] }, regex: "^\\s*$" } }, 1, 0] } },
    noFaqs: { $sum: { $cond: [{ $eq: [{ $size: { $filter: { input: { $ifNull: ["$faqs", []] }, as: "f", cond: { $and: [{ $regexMatch: { input: { $ifNull: ["$$f.q", ""] }, regex: "\\S" } }, { $regexMatch: { input: { $ifNull: ["$$f.a", ""] }, regex: "\\S" } }] } } } }, 0] }, 1, 0] } },
  } }]).toArray();
  return row ?? { total: 0, noIntro: 0, noFaqs: 0 };
}

/** Orders that look like tests and are not cancelled yet. A match is only a prompt to
    check by hand; nothing here cancels or deletes anything. */
async function possibleTestOrders(): Promise<{ total: number; items: PossibleTestOrder[] }> {
  const w = { status: { $ne: "Cancelled" }, ...testOrderFilter() } as any;
  const [total, rows] = await Promise.all([
    orders().countDocuments(w),
    orders().find(w, { projection: { no: 1, status: 1, createdAt: 1, leadId: 1, "contact.name": 1, "contact.company": 1, "contact.email": 1, "contact.notes": 1 } }).sort({ createdAt: -1, _id: -1 }).limit(20).toArray(),
  ]);
  return { total, items: rows.map((o) => ({ id: String(o._id), no: o.no, who: o.contact.company || o.contact.name, status: o.status, createdAt: o.createdAt, leadId: o.leadId ? String(o.leadId) : null, reasons: testOrderReasons(o.contact) })) };
}

/** Everything the owner still has to confirm before launch, read fresh on each visit.
    Settings values that still equal the built-in defaults are "Check manually", not
    Done: saving any one Settings form inserts defaults for the rest, so a stored
    default is not proof anyone confirmed it. */
export async function launchReadiness() {
  const [saved, cats, productPage, testOrders] = await Promise.all([
    col<Settings>("settings").findOne({ _id: "site" }),
    categoryGaps(),
    adminProducts({ q: "", need: "all", category: null, page: 1, per: 1 }),
    possibleTestOrders(),
  ]);
  const d = defaultSettings(), s = saved ?? d, c = productPage.counts, visible = Math.max(0, c.all - c.hidden);
  const stillDefault = "Still the built-in starting value. Check it against the real shop, then save Company with the correct value.";
  const company = (label: string, value: string, def: string, status = textStatus(value, def)): ReadinessItem => ({
    group: "Company and money", label, status, href: "/admin/settings/#company", fix: "Open Company settings",
    detail: blank(value) ? "Nothing saved yet." : status === "Check manually" ? stillDefault : "Saved in Company settings.",
  });
  const oldOffice = /hor al anz|al zarooni/i.test(s.address ?? "");
  const waMissing = missingNames([["WHATSAPP_TOKEN", env.WHATSAPP_TOKEN], ["WHATSAPP_PHONE_ID", env.WHATSAPP_PHONE_ID], ["WHATSAPP_APP_SECRET", env.WHATSAPP_APP_SECRET], ["WHATSAPP_VERIFY_TOKEN", env.WHATSAPP_VERIFY_TOKEN]]);
  const turnstileMissing = missingNames([["TURNSTILE_SITE_KEY", env.TURNSTILE_SITE_KEY], ["TURNSTILE_SECRET_KEY", env.TURNSTILE_SECRET_KEY]]);
  const gaMissing = missingNames([["NEXT_PUBLIC_GA_ID", env.NEXT_PUBLIC_GA_ID]]);
  const warrantyPoints = (s.productPoints ?? []).filter((p) => /warrant/i.test(p));
  const warrantyIsDefault = warrantyPoints.length > 0 && warrantyPoints.every((p) => d.productPoints.includes(p));
  const product = (label: string, missing: number, need: string, note: string): ReadinessItem => ({
    group: "Products and categories", label, status: countStatus(missing, visible), href: `/admin/products/?need=${need}`, fix: "Open the filtered list",
    detail: `${countDetail(missing, visible, "visible products")}. ${note}`,
  });
  const items: ReadinessItem[] = [
    { group: "Company and money", label: "Legal name on the trade licence", status: textStatus(s.legalName), href: "/admin/settings/#company", fix: "Open Company settings", detail: blank(s.legalName) ? "Nothing saved yet. Needed before any tax invoice." : "Saved in Company settings. Check it matches the licence word for word." },
    { group: "Company and money", label: "Tax registration number (TRN)", status: trnStatus(s.trn), href: "/admin/settings/#company", fix: "Open Company settings", detail: blank(s.trn) ? "Nothing saved yet." : trnStatus(s.trn) === "Done" ? "A 15-digit TRN is saved (the number itself is not shown here)." : "What is saved is not 15 digits. Check it against the tax certificate." },
    oldOffice
      ? { group: "Company and money", label: "Address", status: "Check manually", href: "/admin/settings/#company", fix: "Open Company settings", detail: "The saved address still names the old office. The website already shows the corrected address until Settings is re-saved, so fix and save it here to make the saved record true." }
      : company("Address", s.address, d.address),
    { ...company("WhatsApp for orders", s.whatsapp, d.whatsapp, phoneStatus(s.whatsapp, d.whatsapp)), detail: blank(s.whatsapp) ? "Nothing saved yet. Website order buttons open this number." : phoneStatus(s.whatsapp, d.whatsapp) === "Done" ? "Saved in Company settings." : s.whatsapp.trim() === d.whatsapp ? stillDefault : "What is saved does not look like a valid phone number. Check it in Company settings." },
    { ...company("Phone (office or second mobile)", s.office || s.phone2, s.office ? d.office : d.phone2, phoneStatus(s.office || s.phone2, s.office ? d.office : d.phone2)), detail: blank(s.office) && blank(s.phone2) ? "No office phone and no second mobile saved." : phoneStatus(s.office || s.phone2, s.office ? d.office : d.phone2) === "Done" ? "Saved in Company settings." : (s.office || s.phone2).trim() === (s.office ? d.office : d.phone2) ? stillDefault : "What is saved does not look like a valid phone number. Check it in Company settings." },
    company("Opening hours", s.hours, d.hours),
    { group: "Company and money", label: "VAT settings confirmed by the accountant", status: s.vatConfirmed ? "Done" : "Missing", href: "/admin/settings/#money", fix: "Open VAT settings", detail: s.vatConfirmed ? "The confirmation box is ticked in VAT, profit and delivery." : "The confirmation box is not ticked. Ask the accountant, then tick it. The VAT percent itself is not treated as confirmed until then." },
    { group: "Company and money", label: "Delivery charge", status: s.deliveryFils === null || s.deliveryFils === undefined ? "Check manually" : "Done", href: "/admin/settings/#money", fix: "Open delivery settings", detail: s.deliveryFils === null || s.deliveryFils === undefined ? "The delivery charge is empty, which means it is confirmed with each order. Set a charge, or keep this only if that is really the policy. The free-delivery threshold alone does not settle it." : "A delivery charge is saved, with the free-delivery threshold beside it." },
    { group: "Company and money", label: "Warranty wording", status: !warrantyPoints.length ? "Missing" : warrantyIsDefault ? "Check manually" : "Done", href: "/admin/settings/#menus", fix: "Open Menus and small texts", detail: !warrantyPoints.length ? "No product-page point mentions a warranty. Add the real warranty wording, or leave it out on purpose." : warrantyIsDefault ? "The warranty point is still the built-in starting text. Confirm the real warranty period and terms before launch; do not launch on a guessed promise." : "A warranty point is saved in the product-page points. The terms behind it still have to be true." },
    { group: "Connections", label: "Google Analytics (GA)", status: envStatus(gaMissing), href: "/admin/settings/#connections", fix: "See connection steps", detail: envDetail(gaMissing, "NEXT_PUBLIC_GA_ID is set. After redeploying, check Google Analytics Realtime while opening the live site; code cannot prove Google is receiving visits.") },
    { group: "Connections", label: "Meta WhatsApp Business", status: !waMissing.length && env.WHATSAPP_BUSINESS_ID ? "Done" : "Deferred — owner decision", href: "/admin/settings/#connections", fix: "See connection steps", detail: !waMissing.length && env.WHATSAPP_BUSINESS_ID ? "All WhatsApp names are set, including the business ID for templates. Send a test message to the business number and check it arrives in the WhatsApp inbox." : `Deferred by the owner, not a failure: the business number decision comes first. A number already active in the WhatsApp / WhatsApp Business phone app cannot simply be reused for the Cloud API — Meta may offer coexistence for some numbers, otherwise a dedicated new number is needed and must not be used in the phone app. Decide which number, then follow the connection steps.${waMissing.length ? ` Still to set after that decision: ${waMissing.join(", ")}${env.WHATSAPP_BUSINESS_ID ? "" : ", WHATSAPP_BUSINESS_ID (for templates after the 24-hour window)"}.` : " Receiving and replying names are set; WHATSAPP_BUSINESS_ID is still needed for templates after the 24-hour window."}` },
    { group: "Connections", label: "Cloudflare Turnstile (spam check)", status: envStatus(turnstileMissing), href: "/admin/settings/#connections", fix: "See connection steps", detail: envDetail(turnstileMissing, "Both Turnstile keys are set. Open a quote or contact form on the live site and check the Turnstile box appears and the form still sends.") },
    { group: "Connections", label: "SITE_URL is exactly the live address", status: isLiveDomain ? "Done" : "Missing", href: "/admin/settings/#connections", fix: "See connection steps", detail: isLiveDomain ? "SITE_URL is exactly https://www.lockshieldcart.com." : `SITE_URL is now ${env.SITE_URL}. For launch it must be exactly https://www.lockshieldcart.com (with www, no trailing slash), then redeploy. Every other address stays blocked from search engines on purpose.` },
    { group: "Products and categories", label: "Category intros", status: countStatus(cats.noIntro, cats.total), href: "/admin/categories/", fix: "Open Categories", detail: `${countDetail(cats.noIntro, cats.total, "categories")} with no short intro above the products.` },
    { group: "Products and categories", label: "Category FAQs", status: countStatus(cats.noFaqs, cats.total), href: "/admin/categories/", fix: "Open Categories", detail: `${countDetail(cats.noFaqs, cats.total, "categories")} with no written question and answer.` },
    product("Product part numbers (SKU)", c.sku, "sku", "Part numbers are also how price files match products."),
    product("Product brands", c.brand, "brand", "Guessed brands count here until a save confirms them."),
    product("Product specs", c.specs, "specs", "Specs are the “Label: value” lines in the full description; a product needs at least three before they show as a spec table."),
    product("Product photos", c.photo, "photo", "Visible products with no photo at all."),
    product("Product prices", c.price, "price", "These show “Ask for price” until a price is saved."),
    product("Product stock tracking", c.untracked, "untracked", `Stock quantity is not tracked for these, so the old in-stock tick decides. Low stock: ${c.low.toLocaleString("en-US")}, out of stock: ${c.out.toLocaleString("en-US")} (tracked products).`),
    { group: "CRM", label: "Qualified Pipeline stage (optional)", status: customStageStatus(s.crmStages, "Qualified"), href: "/admin/settings/#crm", fix: "Open CRM settings", detail: customStageStatus(s.crmStages, "Qualified") === "Done" ? "Qualified is saved as an extra Pipeline stage. Custom stages are board labels only; reports still use New, Contacted, Quoted, Won and Lost." : "Qualified is not saved, so it does not appear on the board. Add it in Settings → CRM pipeline and customer fields → Extra pipeline stages if wanted. Optional, not a launch blocker; nothing is created automatically." },
    { group: "Orders", label: "Possible test orders still open", status: testOrders.total ? "Check manually" : "Done", href: "/admin/orders/", fix: "Open Orders", detail: testOrders.total ? `${testOrders.total.toLocaleString("en-US")} order${testOrders.total === 1 ? "" : "s"} look like tests and ${testOrders.total === 1 ? "is" : "are"} not cancelled. Check each one below by hand before cancelling anything.` : "No open order looks like a test by name, company, note or email. Orders with ordinary-looking details cannot be spotted this way." },
  ];
  return { items, summary: readinessSummary(items), testOrders, savedSettings: !!saved };
}
