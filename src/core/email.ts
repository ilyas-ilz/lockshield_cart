import { aed } from "./money";

/** Pure email helpers: no secrets, no database, easy to unit test. Cost/margin are never inputs here. */
export type SmtpSettings = { SMTP_HOST?: string; SMTP_PORT?: string; SMTP_USER?: string; SMTP_PASS?: string; SMTP_FROM?: string; SMTP_SECURE?: string; ORDER_NOTIFY_EMAIL?: string };
export type Mail = { subject: string; text: string; html: string };
export type MailLine = { name: string; sku?: string | null; qty: number; unitFils: number | null };

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
export const isEmail = (v: string | null | undefined): v is string => !!v && v.trim().length <= 254 && EMAIL.test(v.trim());
/** SMTP_FROM may be "Shop Name <mail@example.com>" or a plain address. */
export const fromAddress = (v: string | undefined) => { const m = (v ?? "").trim().match(/<([^<>]+)>\s*$/); return (m ? m[1]! : (v ?? "").trim()).trim(); };

/** Names still missing or wrong, in plain form for the Connections panel. Values are never returned. */
export function smtpProblems(s: SmtpSettings): string[] {
  const bad: string[] = [];
  if (!s.SMTP_HOST?.trim()) bad.push("SMTP_HOST");
  const port = Number(s.SMTP_PORT);
  if (!s.SMTP_PORT?.trim() || !Number.isInteger(port) || port < 1 || port > 65535) bad.push("SMTP_PORT");
  if (!s.SMTP_USER?.trim()) bad.push("SMTP_USER");
  if (!s.SMTP_PASS) bad.push("SMTP_PASS");
  if (!isEmail(fromAddress(s.SMTP_FROM))) bad.push("SMTP_FROM");
  if (s.SMTP_SECURE?.trim() && !["true", "false", "1", "0", "yes", "no"].includes(s.SMTP_SECURE.trim().toLowerCase())) bad.push("SMTP_SECURE");
  if (s.ORDER_NOTIFY_EMAIL?.trim() && !isEmail(fromAddress(s.ORDER_NOTIFY_EMAIL))) bad.push("ORDER_NOTIFY_EMAIL");
  return bad;
}
export const smtpConfigured = (s: SmtpSettings) => smtpProblems(s).length === 0;
/** Shop inbox for new order/enquiry alerts; falls back to the sending address. */
export const orderNotifyAddress = (s: SmtpSettings) => fromAddress(s.ORDER_NOTIFY_EMAIL?.trim() ? s.ORDER_NOTIFY_EMAIL : s.SMTP_FROM);
/** Port 465 is implicit TLS. Other ports upgrade with STARTTLS, which the mailer requires. */
export function smtpSecure(s: SmtpSettings): boolean {
  const v = s.SMTP_SECURE?.trim().toLowerCase();
  if (v) return ["true", "1", "yes"].includes(v);
  return Number(s.SMTP_PORT) === 465;
}

export const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const day = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dubai" }).format(new Date(d));
const linesText = (lines: MailLine[]) => lines.map((l) => `- ${l.qty} x ${l.name}${l.sku ? ` (${l.sku})` : ""}${l.unitFils === null ? "" : ` — ${aed(l.unitFils)} each, ${aed(l.unitFils * l.qty)}`}`).join("\n");
const linesHtml = (lines: MailLine[]) => `<table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px">${lines.map((l) => `<tr><td style="border-bottom:1px solid #e5e7eb">${l.qty} x ${esc(l.name)}${l.sku ? `<br><span style="color:#6b7280">${esc(l.sku)}</span>` : ""}</td><td align="right" style="border-bottom:1px solid #e5e7eb;white-space:nowrap">${l.unitFils === null ? "" : `${aed(l.unitFils)} each<br><strong>${aed(l.unitFils * l.qty)}</strong>`}</td></tr>`).join("")}</table>`;
function wrap(title: string, bodyHtml: string, siteUrl: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f7f8;font-family:Arial,Helvetica,sans-serif;color:#17181c"><div style="max-width:640px;margin:0 auto;padding:24px 16px"><div style="background:#ffffff;border-radius:14px;padding:28px"><p style="margin:0 0 18px;font-size:20px;font-weight:700;color:#c8102e">Lock Shield Cart</p><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(title)}</h1>${bodyHtml}<p style="margin:24px 0 0;font-size:13px;color:#6b7280">Lock Shield Cart · <a href="${esc(siteUrl)}" style="color:#c8102e">${esc(siteUrl.replace(/^https?:\/\//, ""))}</a></p></div></div></body></html>`;
}
const button = (href: string, label: string) => `<p style="margin:20px 0"><a href="${esc(href)}" style="display:inline-block;background:#c8102e;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${esc(label)}</a></p><p style="font-size:13px;color:#6b7280;word-break:break-all">${esc(href)}</p>`;
const p = (t: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6">${esc(t)}</p>`;

export function testMail(siteUrl: string, by: string): Mail {
  const subject = "Lock Shield Cart email test";
  const text = `Hello,\n\nThis is a test email from Lock Shield Cart, sent by ${by}. SMTP email is working.\n\n${siteUrl}\n`;
  return { subject, text, html: wrap(subject, p("Hello,") + p(`This is a test email from Lock Shield Cart, sent by ${by}. SMTP email is working.`) + button(siteUrl, "Open the shop"), siteUrl) };
}

export function quoteMail(i: { siteUrl: string; name: string; no: string; url: string; validUntil: Date; lines: MailLine[]; goodsFils: number; deliveryFils: number | null; vatFils: number; totalFils: number; terms: string }): Mail {
  const subject = `Your quotation ${i.no} from Lock Shield Cart`;
  const totals = [`Goods: ${aed(i.goodsFils)}`, ...(i.deliveryFils ? [`Delivery: ${aed(i.deliveryFils)}`] : []), `VAT: ${aed(i.vatFils)}`, `Total: ${aed(i.totalFils)}`];
  const text = `Hello ${i.name},\n\nHere is your quotation ${i.no}. It is valid until ${day(i.validUntil)}.\n\n${linesText(i.lines)}\n\n${totals.join("\n")}\n\nOpen your quotation: ${i.url}\n${i.terms ? `\nTerms: ${i.terms}\n` : ""}\nThank you,\nLock Shield Cart\n`;
  const html = wrap(subject, p(`Hello ${i.name},`) + p(`Here is your quotation ${i.no}. It is valid until ${day(i.validUntil)}.`) + linesHtml(i.lines) + `<p style="margin:16px 0 0;font-size:15px;line-height:1.7;text-align:right">${totals.map((t, n) => n === totals.length - 1 ? `<strong>${esc(t)}</strong>` : esc(t)).join("<br>")}</p>` + button(i.url, "Open your quotation") + (i.terms ? p(`Terms: ${i.terms}`) : "") + p("Thank you,"), i.siteUrl);
  return { subject, text, html };
}

export function invoiceMail(i: { siteUrl: string; name: string; no: string; credit: boolean; dueAt: Date; lines: MailLine[]; netFils: number; vatFils: number; totalFils: number; paidFils: number; terms: string }): Mail {
  const label = i.credit ? "credit note" : "invoice", open = Math.max(0, i.totalFils - i.paidFils);
  const subject = `Your ${label} ${i.no} from Lock Shield Cart`;
  const totals = [`Before VAT: ${aed(i.netFils)}`, `VAT: ${aed(i.vatFils)}`, `Total: ${aed(i.totalFils)}`, ...(i.credit ? [] : [`Received: ${aed(i.paidFils)}`, `Still open: ${aed(open)}`, `Due: ${day(i.dueAt)}`])];
  const text = `Hello ${i.name},\n\nHere is your ${label} ${i.no}.\n\n${linesText(i.lines)}\n\n${totals.join("\n")}\n${i.terms ? `\nPayment details and terms:\n${i.terms}\n` : ""}\nThank you,\nLock Shield Cart\n${i.siteUrl}\n`;
  const html = wrap(subject, p(`Hello ${i.name},`) + p(`Here is your ${label} ${i.no}.`) + linesHtml(i.lines) + `<p style="margin:16px 0 0;font-size:15px;line-height:1.7;text-align:right">${totals.map((t) => t.startsWith("Total:") || t.startsWith("Still open:") ? `<strong>${esc(t)}</strong>` : esc(t)).join("<br>")}</p>` + (i.terms ? `<p style="margin:18px 0 0;font-size:14px;line-height:1.6;white-space:pre-line"><strong>Payment details and terms</strong><br>${esc(i.terms)}</p>` : "") + p("Thank you,"), i.siteUrl);
  return { subject, text, html };
}

export type MailContact = { name: string; phone?: string; email?: string; company?: string; emirate?: string; address?: string; notes?: string };
const contactLines = (c: MailContact) => [`Name: ${c.name}`, ...(c.company ? [`Company: ${c.company}`] : []), ...(c.phone ? [`Phone: ${c.phone}`] : []), ...(c.email ? [`Email: ${c.email}`] : []), ...(c.emirate ? [`Emirate: ${c.emirate}`] : []), ...(c.address ? [`Address: ${c.address}`] : []), ...(c.notes ? [`Notes: ${c.notes}`] : [])];
const contactHtml = (c: MailContact) => `<p style="margin:16px 0 0;font-size:15px;line-height:1.7;white-space:pre-line">${contactLines(c).map(esc).join("<br>")}</p>`;

/** New website order: shop copy (admin link) and customer confirmation. Selling prices only. */
export function orderMail(i: { siteUrl: string; audience: "shop" | "customer"; no: string; url: string; contact: MailContact; lines: MailLine[]; goodsFils: number; deliveryFils: number | null; vatFils: number; totalFils: number; needsQuote: boolean }): Mail {
  const shop = i.audience === "shop";
  const subject = shop ? `New order ${i.no} — ${i.contact.company || i.contact.name}` : `We received your order ${i.no} — Lock Shield Cart`;
  const totals = [`Goods: ${aed(i.goodsFils)}`, i.deliveryFils === null ? "Delivery: confirmed with you" : `Delivery: ${aed(i.deliveryFils)}`, `VAT: ${aed(i.vatFils)}`, i.needsQuote ? "Total: price to be confirmed for items without a price" : `Total: ${aed(i.totalFils)}`];
  const intro = shop ? `A new order ${i.no} was placed on the website.` : `Hello ${i.contact.name}, thank you. We received your order ${i.no} and our team will contact you to confirm it.`;
  const text = `${intro}\n\n${linesText(i.lines)}\n\n${totals.join("\n")}\n${shop ? `\nCustomer:\n${contactLines(i.contact).join("\n")}\n` : ""}\n${shop ? "Open in admin" : "View your order"}: ${i.url}\n\nLock Shield Cart\n`;
  const html = wrap(subject, p(intro) + linesHtml(i.lines) + `<p style="margin:16px 0 0;font-size:15px;line-height:1.7;text-align:right">${totals.map((t, n) => n === totals.length - 1 ? `<strong>${esc(t)}</strong>` : esc(t)).join("<br>")}</p>` + (shop ? contactHtml(i.contact) : "") + button(i.url, shop ? "Open in admin" : "View your order"), i.siteUrl);
  return { subject, text, html };
}

/** New website enquiry: shop alert and customer acknowledgement. */
export function enquiryMail(i: { siteUrl: string; audience: "shop" | "customer"; kindLabel: string; url: string; contact: MailContact; summary: string; message: string; fileName?: string | null }): Mail {
  const shop = i.audience === "shop";
  const subject = shop ? `New ${i.kindLabel.toLowerCase()} enquiry — ${i.contact.company || i.contact.name}` : "We received your request — Lock Shield Cart";
  const intro = shop ? `A new ${i.kindLabel.toLowerCase()} enquiry came from the website: ${i.summary}` : `Hello ${i.contact.name}, thank you. We received your request and our team will contact you on the number you gave.`;
  const detail = [i.message, ...(i.fileName ? [`Attached file: ${i.fileName}`] : [])].filter(Boolean).join("\n");
  const text = `${intro}\n${detail ? `\n${detail}\n` : ""}${shop ? `\nCustomer:\n${contactLines(i.contact).join("\n")}\n` : ""}\n${shop ? "Open in admin" : "Open the shop"}: ${i.url}\n\nLock Shield Cart\n`;
  const html = wrap(subject, p(intro) + (detail ? `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;white-space:pre-line">${esc(detail)}</p>` : "") + (shop ? contactHtml(i.contact) : "") + button(i.url, shop ? "Open in admin" : "Open the shop"), i.siteUrl);
  return { subject, text, html };
}

export function resetMail(i: { siteUrl: string; name: string; url: string }): Mail {
  const subject = "Reset your Lock Shield Cart staff password";
  const text = `Hello ${i.name},\n\nAn admin asked us to send you a password reset link for your Lock Shield Cart staff account. It works once and expires in 1 hour.\n\nReset your password: ${i.url}\n\nIf you did not ask for this, tell your admin. Your password has not changed yet.\n`;
  return { subject, text, html: wrap(subject, p(`Hello ${i.name},`) + p("An admin asked us to send you a password reset link for your Lock Shield Cart staff account. It works once and expires in 1 hour.") + button(i.url, "Reset your password") + p("If you did not ask for this, tell your admin. Your password has not changed yet."), i.siteUrl) };
}
