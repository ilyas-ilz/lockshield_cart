"use server";
import { z } from "zod";
import { Attribution } from "@/core/attribution";
import { EMIRATES } from "@/core/crm";
import { orderMessage } from "@/core/order-message";
import { breakdown } from "@/core/pricing";
import { isAvailable, maxQty, stockLabel } from "@/core/stock";
import { toE164 } from "@/core/phone";
import { waLink } from "@/core/whatsapp-link";
import { col } from "../db";
import type { Totals } from "../crm-types";
import { allow, calm } from "../rate-limit";
import { linesFor, placeOrder, readSettings, totalsFor } from "../repos/orders";
import { products } from "../repos/catalog";
import { abs } from "../seo";
const Items = z.array(z.object({ id: z.number().int().positive(), qty: z.number().int().min(1).max(9999) })).min(1).max(200);
/** The words before the dash belong to orders the shop makes from quotations. */
const Key = z.string().regex(/^(?!quote-)[a-z0-9-]{16,64}$/i);
/** Per line: the effective VAT for that product plus its unit price split before/with VAT.
    vatBps/vatIn at the top level are the shop defaults (delivery and labels). No cost data here. */
export type Priced = { lines: { id: number; slug: string; name: string; imageKey: string | null; qty: number; unitFils: number | null; inStock: boolean; stockLabel: string; maxQty: number | null; vatBps: number; vatIn: boolean; unitNetFils: number | null; unitGrossFils: number | null }[]; totals: Totals; vatBps: number; vatIn: boolean; freeFromFils: number };
export async function priceCart(raw: unknown): Promise<Priced | null> {
  const r = Items.safeParse(raw); if (!r.success || !(await calm("price"))) return null; const items = r.data;
  const [lines, s, stock] = await Promise.all([linesFor(items), readSettings(), products().find({ _id: { $in: items.map((i) => i.id) } }, { projection: { inStock: 1, trackStock: 1, stockQty: 1, lowStockAt: 1, showStockQty: 1 } }).toArray()]);
  return { lines: lines.map((l) => { const v = { vatBps: l.vatBps ?? s.vatBps, pricesIncludeVat: l.pricesIncludeVat ?? s.pricesIncludeVat }, b = l.unitFils === null ? null : breakdown(l.unitFils, v); return { id: l.productId!, slug: l.slug!, name: l.name, imageKey: l.imageKey, qty: l.qty, unitFils: l.unitFils, inStock: (() => { const x = stock.find((y) => y._id === l.productId); return x ? isAvailable(x) : false; })(), stockLabel: (() => { const x = stock.find((y) => y._id === l.productId); return x ? stockLabel(x, { showStockQty: s.showStockQtyDefault, lowStockAt: s.defaultLowStockAt }) : "Available on Request"; })(), maxQty: (() => { const x = stock.find((y) => y._id === l.productId); return x ? maxQty(x) : null; })(), vatBps: v.vatBps, vatIn: v.pricesIncludeVat, unitNetFils: b?.netFils ?? null, unitGrossFils: b?.grossFils ?? null }; }), totals: totalsFor(lines, s), vatBps: s.vatBps, vatIn: s.pricesIncludeVat, freeFromFils: s.freeDeliveryFromFils };
}
const t = (n: number) => z.string().trim().max(n).default("");
const Contact = z.object({ name: z.string().trim().min(2, "Enter your name").max(100), phone: z.string().trim().transform((s, c) => toE164(s) ?? (c.addIssue({ code: "custom", message: "Enter a mobile number we can call, like 050 123 4567" }), z.NEVER)), emirate: z.enum(EMIRATES), company: t(120), trn: z.string().trim().transform((s) => s.replace(/\s/g, "")).refine((s) => s === "" || /^\d{15}$/.test(s), "A UAE TRN has 15 digits").default(""), email: z.union([z.literal(""), z.email("This email address looks wrong")]).default(""), address: t(300), notes: t(1500) });
export type OrderResult = { ok: true; token: string; wa: string } | { ok: false; error: string; fields?: Record<string, string>; reprice?: true };
export async function sendOrder(raw: { key: unknown; items: unknown; contact: unknown; seenFils: unknown; from: unknown; website?: unknown }): Promise<OrderResult> {
  if (!raw || typeof raw !== "object" || raw.website) return { ok: false, error: "We could not check this form. Please use WhatsApp." };
  const key = Key.safeParse(raw.key), items = Items.safeParse(raw.items), c = Contact.safeParse(raw.contact), seen = z.number().int().min(0).safeParse(raw.seenFils);
  if (!c.success) return { ok: false, error: "Please check the marked fields.", fields: Object.fromEntries(c.error.issues.map((i) => [String(i.path[0]), i.message])) };
  if (!key.success || !items.success || !seen.success) return { ok: false, error: "Your cart could not be read. Reload the page and try again." };
  if (!(await allow("order", 10, 10))) return { ok: false, error: "Too many orders from this connection. Please use WhatsApp or try again in 10 minutes." };
  let from: unknown = {}; try { from = JSON.parse(String(raw.from || "{}")); } catch { /* optional */ }
  let r; try { r = await placeOrder({ key: key.data, items: items.data, contact: c.data, seenFils: seen.data, attribution: Attribution.parse(from) }); }
  catch (e) { const m = (e as Error).message ?? ""; if (/stock|available/i.test(m)) return { ok: false, error: m }; throw e; }
  if ("changed" in r) return { ok: false, reprice: true, error: "A price changed since you opened the cart. Please check the new total and order again." };
  const { order: o } = r, s = await readSettings();
  return { ok: true, token: o.token, wa: waLink(s.whatsapp, orderMessage({ no: o.no, lines: o.lines, totalFils: o.totals.totalFils, deliveryFils: o.totals.deliveryFils, needsQuote: o.totals.needsQuote, emirate: o.contact.emirate, url: abs(`/order/${o.token}/`) })) };
}
/** Keeps an unfinished cart only when the visitor gave a number, as the form says. */
export async function keepCart(raw: { key: unknown; items: unknown; phone: unknown; name: unknown }) {
  if (!raw || typeof raw !== "object") return;
  const key = Key.safeParse(raw.key), items = Items.safeParse(raw.items), phone = toE164(String(raw.phone ?? "")); if (!key.success || !items.success || !phone || !(await allow("cart", 30, 10))) return;
  if (await col("orders").findOne({ key: key.data }, { projection: { _id: 1 } })) return;
  await col<any>("carts").updateOne({ _id: key.data }, { $set: { items: items.data, phone, name: String(raw.name ?? "").slice(0, 100), updatedAt: new Date() }, $setOnInsert: { createdAt: new Date(), contacted: null } }, { upsert: true });
}
