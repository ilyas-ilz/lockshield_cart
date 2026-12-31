import { z } from "zod";
import { cleanHtml, siteHref } from "./html";
export { blank } from "./section-blank";

/** Colour choices are fixed, so an edit can never break contrast. */
export const THEMES = ["red", "amber", "peach", "sky", "mint", "sand", "lilac", "grey", "white"] as const;
export type Theme = (typeof THEMES)[number];
export type Img = { key: string; alt: string } | null;

export type Field =
  | { name: string; label: string; kind: "text" | "area" | "html" | "href"; max?: number; hint?: string; required?: boolean }
  | { name: string; label: string; kind: "image" | "theme" | "products"; hint?: string; maxItems?: number }
  | { name: string; label: string; kind: "number"; min: number; max: number; hint?: string }
  | { name: string; label: string; kind: "select"; options: { value: string; label: string }[]; hint?: string }
  | { name: string; label: string; kind: "list"; item: string; fields: Field[]; maxItems: number; hint?: string };

const safeHref = z.string().trim().max(300).transform(siteHref).refine((h) => h === "" || /^(\/(?![\/\\])|#|https:\/\/|tel:|mailto:)/.test(h), "Use a page address such as /shop/ or a full https address");
function toSchema(f: Field): z.ZodType {
  switch (f.kind) {
    case "text": return f.required ? z.string().trim().min(1, `${f.label} is empty`).max(f.max ?? 140) : z.string().trim().max(f.max ?? 140).default("");
    case "area": return z.string().trim().max(f.max ?? 800).default("");
    case "html": return z.string().max(60_000).default("").transform((h) => cleanHtml(h));
    case "href": return safeHref.default("");
    case "image": return z.object({ key: z.string().regex(/^public\/img\/[a-z0-9-]+$/), alt: z.string().trim().max(200).default("") }).nullable().default(null);
    case "theme": return z.enum(THEMES).default("white");
    case "products": return z.array(z.number().int().positive()).max(f.maxItems ?? 12).default([]);
    case "number": return z.coerce.number().int().min(f.min).max(f.max).default(f.min);
    case "select": return z.enum(f.options.map((o) => o.value) as [string, ...string[]]).default(f.options[0]!.value);
    case "list": return z.array(objectOf(f.fields)).max(f.maxItems).default([]);
  }
}
const objectOf = (fields: Field[]) => z.object(Object.fromEntries(fields.map((f) => [f.name, toSchema(f)])));

const t = (name: string, label: string, max?: number, required = false): Field => ({ name, label, kind: "text", max, required });
const area = (name: string, label: string, max?: number): Field => ({ name, label, kind: "area", max });
const href = (name = "href", label = "Link"): Field => ({ name, label, kind: "href", hint: "Example: /product-category/fire-alarm/" });
const image: Field = { name: "image", label: "Picture", kind: "image" };
const theme: Field = { name: "theme", label: "Colour", kind: "theme" };
const list = (name: string, label: string, item: string, maxItems: number, fields: Field[]): Field => ({ name, label, kind: "list", item, maxItems, fields });

export type SectionDef = { type: string; label: string; hint: string; fields: Field[] };
const DEFS: SectionDef[] = [
  { type: "hero", label: "Main banner", hint: "Large opening block with buttons and product photos", fields: [t("title", "Heading", 90, true), area("text", "Text", 260), theme, list("buttons", "Buttons", "button", 2, [t("label", "Button text", 30, true), href()]), list("pictures", "Product photos", "photo", 2, [image]), list("tiles", "Side tiles", "tile", 2, [t("title", "Heading", 60, true), area("text", "Text", 160), t("action", "Dashed box text", 60), href(), theme, image])] },
  { type: "categories", label: "Category tiles", hint: "Product counts are filled in from the catalogue", fields: [t("title", "Heading"), list("items", "Tiles", "tile", 12, [t("title", "Name", 40, true), href(), theme, image])] },
  { type: "facts", label: "Facts in a row", hint: "Short true facts: delivery, warranty, approvals, years in business", fields: [list("items", "Facts", "fact", 5, [t("value", "Fact", 40, true), t("label", "Explanation", 80)])] },
  { type: "products", label: "Product row", hint: "Prices and stock always come from the catalogue", fields: [t("title", "Heading", 80), t("more", "Button text", 30), href("moreHref", "Button link"), { name: "source", label: "Which products", kind: "select", options: [{ value: "chosen", label: "Ones I choose" }, { value: "category", label: "From a category" }] }, { name: "ids", label: "Chosen products", kind: "products", maxItems: 12 }, href("path", "Category link"), { name: "limit", label: "How many", kind: "number", min: 2, max: 12 }] },
  { type: "risk", label: "What could burn", hint: "Visitors pick a material and see the right extinguisher", fields: [t("title", "Heading", 80, true), area("note", "Small note", 200), list("items", "Choices", "choice", 6, [t("label", "Material", 30, true), t("name", "Extinguisher type", 40, true), t("classes", "Fire classes", 60), { name: "ids", label: "Product", kind: "products", maxItems: 1 }, href(), theme])] },
  { type: "tiles", label: "Service or link tiles", hint: "Up to six linked tiles", fields: [t("title", "Heading", 80), t("more", "Button text", 30), href("moreHref", "Button link"), list("items", "Tiles", "tile", 6, [t("title", "Heading", 60, true), area("text", "Text", 200), href(), theme, image])] },
  { type: "brands", label: "Brands", hint: "Shows the brands with the most products", fields: [t("title", "Heading", 60), { name: "limit", label: "How many", kind: "number", min: 4, max: 40 }] },
  { type: "steps", label: "Steps", hint: "Short steps in order", fields: [t("title", "Heading", 80), list("items", "Steps", "step", 6, [t("title", "Step", 60, true), area("text", "Text", 200)])] },
  { type: "faq", label: "Questions and answers", hint: "Also given to Google as structured data", fields: [t("title", "Heading", 80), list("items", "Questions", "question", 20, [t("q", "Question", 200, true), area("a", "Answer", 1200)])] },
  { type: "guides", label: "Latest guides", hint: "Newest articles", fields: [t("title", "Heading", 80), { name: "limit", label: "How many", kind: "number", min: 2, max: 9 }] },
  { type: "text", label: "Text", hint: "Headings, paragraphs, lists and links", fields: [t("title", "Heading", 120), { name: "html", label: "Text", kind: "html" }] },
  { type: "picture", label: "Picture and text", hint: "A photo beside a short text", fields: [t("title", "Heading", 90, true), area("text", "Text", 800), theme, image, t("label", "Button text", 30), href()] },
  { type: "contact", label: "Contact details", hint: "Phones, address and hours come from Settings", fields: [t("title", "Heading", 80, true)] },
  { type: "form", label: "Enquiry form", hint: "Each entry becomes an enquiry", fields: [t("title", "Heading", 80, true), area("text", "Text", 300), { name: "kind", label: "Form", kind: "select", options: [{ value: "quote", label: "Quote request with file upload" }, { value: "message", label: "Short message" }, { value: "service", label: "Service booking" }] }] },
];
export const SECTIONS: Record<string, SectionDef> = Object.fromEntries(DEFS.map((d) => [d.type, d]));
const schemas = Object.fromEntries(DEFS.map((d) => [d.type, objectOf(d.fields)]));

export type Section = { id: string; type: string; hidden: boolean; data: Record<string, any> };
const shell = z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), type: z.string(), hidden: z.boolean().default(false), data: z.record(z.string(), z.unknown()) });

/** Validates every section. Throws one readable message that names the section with the problem. */
export function parseSections(input: unknown): Section[] {
  const rows = z.array(shell).max(40, "A page can hold 40 sections").parse(input), seen = new Set<string>();
  return rows.map((s, i) => {
    const def = SECTIONS[s.type];
    if (!def) throw new Error(`Section ${i + 1} has an unknown type`);
    if (seen.has(s.id)) throw new Error(`Section ${i + 1} is listed twice`);
    seen.add(s.id);
    const r = schemas[s.type]!.safeParse(s.data);
    if (!r.success) throw new Error(`${def.label} (section ${i + 1}): ${r.error.issues[0]!.message}`);
    return { ...s, data: r.data as Record<string, unknown> };
  });
}
export const visible = (l: Section[]) => l.filter((s) => !s.hidden);
/** The one section whose heading is the page's H1. */
export const headingId = (l: Section[]) => visible(l).find((s) => typeof s.data.title === "string" && s.data.title)?.id ?? null;
