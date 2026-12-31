import { breakdown } from "./pricing";
/** A line may carry its own VAT snapshot; without one the document default (the two arguments) applies. */
export type MoneyLine = { qty: number; unitFils: number | null; vatBps?: number | null; pricesIncludeVat?: boolean | null };
/**
 * VAT PER LINE (see pricing.ts): each line uses its own rate and included/added treatment,
 * rounded to the nearest fil, and the document VAT is the sum of the line VATs. Rows therefore
 * always add up to the total, including mixed-VAT documents. Each row reports the VAT that
 * applied to it so documents can print the rate per line.
 */
export function invoiceTotals<T extends MoneyLine>(lines: T[], vatBps: number, pricesIncludeVat: boolean) {
  const rows = lines.map((l) => { const v = { vatBps: l.vatBps ?? vatBps, pricesIncludeVat: l.pricesIncludeVat ?? pricesIncludeVat }, b = breakdown((l.unitFils ?? 0) * l.qty, v); return { ...l, vatBps: v.vatBps, pricesIncludeVat: v.pricesIncludeVat, netFils: b.netFils, vatFils: b.vatFils, grossFils: b.grossFils }; });
  const netFils = rows.reduce((s, r) => s + r.netFils, 0), vatFils = rows.reduce((s, r) => s + r.vatFils, 0);
  return { rows, netFils, vatFils, totalFils: netFils + vatFils };
}
export type Draft = { seller: { legalName: string; address: string; trn: string }; buyer: { name: string; address: string; trn: string; notRegistered?: boolean }; lines: MoneyLine[]; totalFils: number; invoiceDate: Date | null; supplyDate: Date | null };
const TRN = /^\d{15}$/;
/** Empty means the invoice is ready. Each line names the missing field in plain words. */
export function invoiceProblems(d: Draft): string[] {
  const p: string[] = [], add = (bad: boolean, t: string) => { if (bad) p.push(t); };
  add(!d.seller.legalName, "Our legal company name is missing in Settings"); add(!d.seller.address, "Our address is missing in Settings"); add(!TRN.test(d.seller.trn), "Our 15-digit TRN is missing in Settings");
  add(!d.buyer.name.trim(), "The customer's name is missing"); add(!d.buyer.address.trim(), "The customer's address is missing"); add(!!d.buyer.trn && !TRN.test(d.buyer.trn), "The customer's TRN must have 15 digits");
  add(!d.buyer.trn && !d.buyer.notRegistered && d.totalFils >= 1_000_000, "From AED 10,000, add the customer's TRN or tick that they are not VAT registered");
  add(!d.lines.length, "Add at least one line"); add(d.lines.some((l) => l.unitFils === null), "Every line needs a price"); add(!d.invoiceDate, "The invoice date is missing"); add(!d.supplyDate, "The supply date is missing"); return p;
}
export const paidFils = (p: { amountFils: number }[]) => p.reduce((s, x) => s + x.amountFils, 0);
export type PayState = "Draft" | "Credited" | "Paid" | "Part paid" | "Overdue" | "Unpaid" | "Credit note";
export function payState(i: { status: "Draft" | "Issued" | "Credited"; totalFils: number; dueAt: Date | string; payments: { amountFils: number }[]; creditOf?: string | null }, now = new Date()): PayState { if (i.status !== "Issued") return i.status; /* A credit note is money we owe back, so it can never be "overdue". */ if (i.creditOf) return "Credit note"; const p = paidFils(i.payments); return p >= i.totalFils ? "Paid" : new Date(i.dueAt) < now ? "Overdue" : p > 0 ? "Part paid" : "Unpaid"; }
