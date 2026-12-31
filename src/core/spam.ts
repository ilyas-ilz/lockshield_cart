/** Pure spam scoring for public forms. Deliberately conservative: a real UAE
    contractor pasting a product link or using a free mailbox must still get
    through. Only a pile-up of signals holds a lead/order for staff review. */
export type Human = "ok" | "unverified" | "bot";
export type SpamInfo = { score: number; reasons: string[]; human: Human; held: boolean; at: Date };
export const HOLD_AT = 50;
const DISPOSABLE = new Set(["mailinator.com","guerrillamail.com","10minutemail.com","tempmail.com","temp-mail.org","yopmail.com","throwawaymail.com","getnada.com","sharklasers.com","dispostable.com","fakeinbox.com","maildrop.cc","mintemail.com","mytemp.email","tempinbox.com","burnermail.io"]);
const SHORT = /(bit\.ly|tinyurl\.com|t\.co|goo\.gl|rb\.gy|cutt\.ly|is\.gd|shorturl|rebrand\.ly)/i;
const KEYWORDS = /(seo services|backlinks?|guest post|link building|rank (your|#)|crypto|bitcoin|forex|casino|viagra|cialis|loan offer|work from home|earn \$|make money online|telegram|whatsapp me at|buy followers|web design services|digital marketing services|app development services)/i;
export const tooFast = (v: unknown, minMs = 2500) => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < minMs; };
export const botUa = (ua: string) => /(bot|crawler|spider|scrapy|curl\/|wget|python-requests|headless|phantom|selenium|puppeteer|playwright|go-http|java\/|libwww)/i.test(ua) && !/(googlebot|bingbot|duckduckbot)/i.test(ua);
const links = (s: string) => (s.match(/https?:\/\/|www\./gi) ?? []).length;
const gibberish = (s: string) => { const w = s.replace(/[^a-z]/gi, ""); return w.length >= 12 && !/[aeiou]/i.test(w); };
export function scoreSpam(i: { human: Human; name?: string; company?: string; email?: string; message?: string; elapsed?: unknown; userAgent?: string; hasFile?: boolean; qty?: number; lines?: number }): SpamInfo {
  let score = 0; const reasons: string[] = [], add = (n: number, r: string) => { score += n; reasons.push(r); };
  const text = `${i.message ?? ""} ${i.company ?? ""}`;
  if (i.human === "unverified") add(25, "Turnstile not verified");
  if (tooFast(i.elapsed)) add(20, "Form filled too fast");
  if (i.userAgent && botUa(i.userAgent)) add(25, "Bot-like browser");
  const n = links(text); if (n >= 3) add(30, `${n} links in message`); else if (n === 2) add(15, "2 links in message"); else if (n === 1 && i.human !== "ok") add(10, "Link without Turnstile");
  if (SHORT.test(text)) add(25, "Shortened link");
  if (KEYWORDS.test(text)) add(35, "Spam keyword");
  const domain = (i.email ?? "").split("@")[1]?.toLowerCase(); if (domain && DISPOSABLE.has(domain)) add(30, "Disposable email");
  if (gibberish(i.name ?? "") || gibberish(i.company ?? "")) add(15, "Gibberish name/company");
  if (/(.)\1{7,}/.test(text)) add(10, "Repeated characters");
  if (i.hasFile && i.human !== "ok") add(15, "File without Turnstile");
  if ((i.qty ?? 0) >= 5000) add(20, "Very large quantity");
  if ((i.lines ?? 0) >= 100) add(15, "Very many order lines");
  return { score, reasons, human: i.human, held: score >= HOLD_AT, at: new Date() };
}
