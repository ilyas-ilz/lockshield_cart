import { readFileSync } from "node:fs";
import { text } from "@/core/html";
import { slugify } from "@/core/slug";
import { parseSections, type Img, type Section, type Theme } from "@/core/sections";
import { col } from "@/server/db";
import { products } from "@/server/repos/catalog";
import { putImage } from "@/server/media";
import { defaultSettings } from "@/server/default-settings";
import type { Settings } from "@/server/types";
import { withImages } from "./content";
import { raw, sitePath } from "./raw";

const cat = (p: string) => `/product-category/${p}/`;
export async function seedSettings() {
  const paths = await catPaths(), s = defaultSettings((w) => cat(paths(w)));
  await col<Settings>("settings").updateOne({ _id: "site" }, { $setOnInsert: s }, { upsert: true });
}
/** Finds the largest category whose address contains the word, so links always point at a real page. */
async function catPaths() {
  const all = await col<any>("categories").find({}, { projection: { path: 1, name: 1, count: 1, parentId: 1 } }).sort({ count: -1 }).toArray();
  return (w: string) => { const hit = all.find((c) => !c.parentId && slugify(c.name).startsWith(w)) ?? all.find((c) => c.path.split("/").at(-1).startsWith(w)) ?? all.find((c) => c.path.includes(w)); if (!hit) throw new Error("No category like " + w); return hit.path as string; };
}
/** Only facts the owner already states on the old site or that the catalogue shows. */
/* Free delivery lives in the hero banner tile, so it is not repeated here. */
const FACTS = [{ value: "2,000+ products", label: "Alarms, extinguishers, valves and spares" }, { value: "No online payment", label: "We confirm stock and price first" }, { value: "1-year warranty", label: "On what we supply" }, { value: "Office in Abu Hail", label: "Mon to Fri 9 to 8, Sat 10 to 5" }];
let n = 0; const sec = (type: string, data: Record<string, unknown>): Section => ({ id: `${type}-${++n}`, type, hidden: false, data });
export async function seedPages() {
  const pic = async (f: string, alt = ""): Promise<Img> => { const i = await putImage(readFileSync(`data/seed-images/${f}.webp`), alt); return { key: i.key, alt }; };
  const p = await catPaths(), id = async (q: RegExp) => { const x = await products().findOne({ name: q }, { projection: { _id: 1 } }); if (!x) throw new Error("No product " + q); return x._id as number; };
  const [powder, co2, foam, wet] = await Promise.all([id(/FKPD6 6kg/i), id(/FKCD5 5kg/i), id(/FKFM6 6L/i), id(/FKWC6 6L/i)]);
  const popular = await Promise.all([/FSP-951/i, /NBG-12LX/i, /ZR-MC-R/i, /KPH65Ah/i, /FKPD6 6kg/i, /FRN-B5108U-R/i, /FRNHR-01M/i, /IRIS4 .*1 Loop/i].map(id));
  const tile = async (title: string, word: string, theme: Theme, image: string) => ({ title, href: cat(p(word)), theme, image: await pic(image) });
  const ext = p("fire-extinguisher");
  const kitchen = { q: "Which extinguisher do I need for a kitchen?", a: "Cooking oil and fat fires need wet chemical (Class F). Keep a CO2 unit nearby for electrical equipment. Never use water on burning oil." };
  const home = [
    sec("hero", { title: "Fire safety equipment across the UAE", text: "Alarm, extinguisher and fire-fighting products, delivered from Dubai.", theme: "red", buttons: [{ label: "Shop fire alarm", href: cat(p("fire-alarm")) }, { label: "Browse all products", href: "/shop/" }] /* quote ask is the BOQ tile below, not repeated here */, pictures: [{ image: await pic("smoke2", "White photoelectric smoke detector") }, { image: await pic("panel", "Teletek addressable fire alarm control panel") }], tiles: [{ title: "Send a BOQ, get one price", action: "Take a photo or choose a file", href: "/request-a-quote/", theme: "amber", image: null }, { title: "Free delivery over AED 1,000", text: "Order here, confirm on WhatsApp, pay later.", href: "/shop/", theme: "white", image: await pic("hose") }] }),
    sec("categories", { title: "", items: [await tile("Fire alarm", "fire-alarm", "sky", "panel2"), await tile("Fire fighting", "fire-fighting", "mint", "valve"), await tile("Emergency lights", "emergency", "peach", "exit"), await tile("Batteries", "batter", "sand", "battery"), await tile("Extinguishers", "fire-extinguisher", "lilac", "ex4"), await tile("Smoke detectors", "smoke", "grey", "smoke"), await tile("Cabinets", "cabinet", "mint", "cabinet")] }),
    sec("facts", { items: FACTS }),
    sec("products", { title: "Popular with contractors", more: "See all", moreHref: "/shop/", source: "chosen", ids: popular, limit: 8 }),
    sec("risk", { title: "What could burn in your building?", note: "A starting point only. We confirm the right type and size before you buy.", items: [{ label: "Fuel, paint, gas", name: "Dry powder", classes: "Class A, B and C", ids: [powder], href: cat(ext), theme: "sky" }, { label: "Paper and wood", name: "Foam", classes: "Class A and B", ids: [foam], href: cat(ext), theme: "sand" }, { label: "Electrical", name: "CO2", classes: "Class B and live electrical", ids: [co2], href: cat(ext), theme: "grey" }, { label: "Cooking oil", name: "Wet chemical", classes: "Class F and A", ids: [wet], href: cat(ext), theme: "peach" }] }),
    /* no internal service tiles on the homepage: the lockshield.ae services band covers refilling/AMC/FM200, so services are not sold twice */
    sec("brands", { title: "Brands we supply", limit: 14 }),
    sec("guides", { title: "Fire safety guides", limit: 3 }),
    sec("faq", { title: "Good questions", items: [kitchen, { q: "Do you deliver outside Dubai?", a: "Yes, across the UAE. Delivery is free on orders over AED 1,000." }, { q: "Can I order without paying online?", a: "Yes. We confirm stock, delivery and payment with you on WhatsApp or by phone." }, { q: "Do you refill and service extinguishers?", a: "Yes. Our services team at lockshield.ae refills CO2, powder and water units, and carries out hydrostatic testing and annual maintenance." }] }),
  ];
  const wp = raw<any[]>("pages"), body = async (slug: string) => withImages(wp.find((x) => x.slug === slug)!.content.rendered);
  const services = raw<any[]>("services"), steps = [{ title: "Tell us what you have", text: "Number of units, type and location." }, { title: "We confirm the price", text: "And a day that suits you." }, { title: "We do the work", text: "You see what was checked and found." }, { title: "We keep the date", text: "And remind you before the next service." }];
  const about: Record<string, [string, string, string]> = { // short, plain intro where the old site had none
    "extinguisher-refilling": ["Fire extinguisher refilling in the UAE", "We refill and check CO2, dry powder and water units for homes, shops, offices and sites.", "ex2"], "co2-extinguisher-refilling": ["CO2 extinguisher refilling", "Refilling and checks for CO2 units, used near electrical equipment and server rooms.", "co2"], "dcp-extinguisher-refilling": ["Dry powder extinguisher refilling", "Refilling and checks for dry chemical powder (DCP) units.", "powder"], "water-extinguisher-refilling": ["Water extinguisher refilling", "Refilling and checks for water units, used on paper, wood and fabric.", "ex0"],
    "hydrostatic-testing": ["Hydrostatic testing for extinguishers", "A pressure test shows whether a cylinder is still safe to refill and use. We test CO2, powder and water cylinders.", "foam"], "co2-hydrostatic-testing": ["CO2 cylinder hydrostatic testing", "Pressure testing for CO2 cylinders, which hold gas at high pressure.", "co2"], "dcp-hydrostatic-testing": ["Dry powder cylinder hydrostatic testing", "Pressure testing for dry chemical powder cylinders.", "powder"], "water-hydrostatic-testing": ["Water cylinder hydrostatic testing", "Pressure testing for water extinguisher cylinders.", "ex0"],
    "annual-maintenance-contract-amc": ["Annual maintenance contract (AMC)", "Planned visits, reports and reminders for the fire safety equipment in your building.", "smoke2"], "fm200-cylinder-refilling": ["FM200 cylinder refilling", "Refilling and service for FM200 clean-agent cylinders.", "wet"], "fit-out-works": ["Fire alarm and fire fighting fit-out works", "Supply and installation for new shops, offices and changed layouts.", "panel"], "rectification-works": ["Fire safety rectification works", "We put right the points raised in an inspection report. Send us the report to start.", "panel2"], "fire-pump-works": ["Fire pump works", "Service and repair for fire pumps and their controls.", "valve"],
  };
  const pages: { _id: string; title: string; seo: { title?: string; description?: string }; sections: Section[] }[] = [
    { _id: "home", title: "Home", seo: { title: "Fire Safety Equipment Supplier in Dubai, UAE | Lock Shield Cart", description: "Buy fire alarms, extinguishers, emergency lights and fire-fighting equipment in the UAE. Free delivery over AED 1,000. Order online and confirm on WhatsApp." }, sections: home },
    { _id: "contact", title: "Contact", seo: { title: "Contact Lock Shield Cart, Dubai", description: "WhatsApp, call or visit Lock Shield Cart in Abu Hail, Dubai, opposite Abu Hail Metro Station." }, sections: [sec("contact", { title: "Talk to Lock Shield Cart" }), sec("form", { title: "Send a message", kind: "message" })] },
    { _id: "request-a-quote", title: "Request a quote", seo: { title: "Request a Quote or Send a BOQ | Lock Shield Cart", description: "Send a BOQ, a list or a photo of a label and get one quotation for fire safety equipment in the UAE." }, sections: [sec("form", { title: "One list, one price", text: "Send a BOQ, a list or a photo of a label. You get a numbered quotation with VAT shown separately.", kind: "quote" })] },
    { _id: "about-us", title: "About us", seo: { title: "About Lock Shield Cart", description: "Who we are and what we supply." }, sections: [sec("text", { title: "About Lock Shield Cart", html: (await body("about-us")).replace(/<h[23]>\s*About Lock Shield Cart\s*<\/h[23]>/i, "") }), sec("contact", { title: "Visit or call" })] },
    ...(await Promise.all([["privacy-policy", "Privacy policy"], ["terms-and-conditions", "Terms and conditions"], ["refund-and-returns-policy", "Refund and returns policy"]].map(async ([s, t]) => ({ _id: s!, title: t!, seo: { title: `${t} | Lock Shield Cart` }, sections: [sec("text", { title: t, html: await body(s!) })] })))),
    { _id: "services", title: "Services", seo: { title: "Fire Safety Services in Dubai and the UAE | Lock Shield Cart", description: "Extinguisher refilling, hydrostatic testing, annual maintenance, FM200 refilling, fit-out and fire pump works." }, sections: [sec("hero", { title: "Fire safety services", text: "Refilling, testing, maintenance and installation across the UAE.", theme: "peach", buttons: [{ label: "Book a service", href: "/request-a-quote/" }], pictures: [{ image: await pic("ex2") }, { image: await pic("powder") }] }),
      ...(await Promise.all([[0, 6], [6, 12]].map(async ([a, b], i) => sec("tiles", { title: i ? "" : "What we do", items: await Promise.all(["extinguisher-refilling", "hydrostatic-testing", "annual-maintenance-contract-amc", "fm200-cylinder-refilling", "fit-out-works", "rectification-works", "fire-pump-works"].slice(a, b).map(async (s, k) => ({ title: about[s]![0].replace(/ in the UAE| for extinguishers/, ""), text: about[s]![1], href: `/services/${s}/`, theme: (["white", "sky", "mint", "sand", "lilac", "peach"] as const)[k % 6], image: await pic(about[s]![2]) }))) })))),
      sec("form", { title: "Book a service", text: "Tell us what you have and where it is.", kind: "service" })] },
    ...(await Promise.all(services.map(async (s) => {
      const slug = s.slug as string, a = about[slug]!, html = await withImages(s.content.rendered.replace(/<style[\s\S]*?<\/style>/g, "")), kids = services.filter((k) => k.parent === s.id);
      return { _id: sitePath(s.link), title: text(s.title.rendered), seo: { title: `${a[0]} | Lock Shield Cart`, description: a[1] }, sections: [
        sec("hero", { title: a[0], text: a[1], theme: "peach", buttons: [{ label: "Book now", href: "#form" }], pictures: [{ image: await pic(a[2]) }] }),
        ...(text(html).length > 40 ? [sec("text", { title: "", html })] : []),
        ...(kids.length ? [sec("tiles", { title: "Choose a type", items: kids.map((k) => ({ title: about[k.slug]![0], text: about[k.slug]![1], href: `/${sitePath(k.link)}/`, theme: "white", image: null })) })] : []),
        sec("steps", { title: "How it works", items: steps }),
        sec("form", { title: "Book this service", text: "Tell us how many units you have and where they are.", kind: "service" })] };
    }))),
  ];
  const now = new Date();
  for (const { sections, ...x } of pages) await col<any>("pages").updateOne({ _id: x._id }, { $setOnInsert: { title: x.title, system: true, published: { sections: parseSections(sections), seo: x.seo, at: now, by: "Import" }, draft: null, version: 1, updatedAt: now } }, { upsert: true });
  return pages.length;
}
