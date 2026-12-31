import { describe, expect, it } from "vitest";
import { fromAddress, invoiceMail, isEmail, quoteMail, resetMail, smtpConfigured, smtpProblems, smtpSecure, testMail } from "@/core/email";

const full = { SMTP_HOST: "smtp.example.com", SMTP_PORT: "587", SMTP_USER: "sales@example.com", SMTP_PASS: "app-password", SMTP_FROM: "Lock Shield Cart <sales@example.com>" };
describe("smtp settings", () => {
  it("names every missing or wrong setting", () => {
    expect(smtpProblems({})).toEqual(["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"]);
    expect(smtpProblems({ ...full, SMTP_PORT: "abc" })).toEqual(["SMTP_PORT"]);
    expect(smtpProblems({ ...full, SMTP_PORT: "70000" })).toEqual(["SMTP_PORT"]);
    expect(smtpProblems({ ...full, SMTP_FROM: "not-an-address" })).toEqual(["SMTP_FROM"]);
    expect(smtpProblems({ ...full, SMTP_SECURE: "maybe" })).toEqual(["SMTP_SECURE"]);
    expect(smtpConfigured(full)).toBe(true);
  });
  it("works out secure from the port unless told", () => {
    expect(smtpSecure({ SMTP_PORT: "465" })).toBe(true);
    expect(smtpSecure({ SMTP_PORT: "587" })).toBe(false);
    expect(smtpSecure({ SMTP_PORT: "587", SMTP_SECURE: "true" })).toBe(true);
    expect(smtpSecure({ SMTP_PORT: "465", SMTP_SECURE: "no" })).toBe(false);
  });
  it("reads the address out of a display-name From", () => {
    expect(fromAddress("Lock Shield Cart <sales@example.com>")).toBe("sales@example.com");
    expect(fromAddress("sales@example.com")).toBe("sales@example.com");
    expect(isEmail("a@b.co")).toBe(true);
    expect(isEmail("a@b")).toBe(false);
    expect(isEmail("")).toBe(false);
  });
});
describe("email templates", () => {
  const lines = [{ name: "Detector <script>alert(1)</script>", sku: "DET-1", qty: 2, unitFils: 5500 }];
  it("quote mail has plain text, escaped html, totals and the customer link", () => {
    const m = quoteMail({ siteUrl: "https://www.lockshieldcart.com", name: "Aisha", no: "QT-00001", url: "https://www.lockshieldcart.com/quote/abc/", validUntil: new Date("2027-01-15T00:00:00Z"), lines, goodsFils: 11000, deliveryFils: null, vatFils: 550, totalFils: 11550, terms: "Pay on delivery." });
    expect(m.subject).toContain("QT-00001");
    expect(m.text).toContain("AED 115.50");
    expect(m.text).toContain("https://www.lockshieldcart.com/quote/abc/");
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).toContain("AED 115.50");
  });
  it("invoice mail shows open amount and due date, credit note does not", () => {
    const base = { siteUrl: "https://www.lockshieldcart.com", name: "Aisha", no: "INV-1", dueAt: new Date("2027-01-20T00:00:00Z"), lines, netFils: 11000, vatFils: 550, totalFils: 11550, paidFils: 5000, terms: "Bank details here" };
    const inv = invoiceMail({ ...base, credit: false });
    expect(inv.text).toContain("Still open: AED 65.50");
    expect(inv.html).toContain("Bank details here");
    const cn = invoiceMail({ ...base, credit: true, no: "CN-1" });
    expect(cn.subject).toContain("credit note CN-1");
    expect(cn.text).not.toContain("Still open");
  });
  it("test and reset mails carry the site link", () => {
    expect(testMail("https://www.lockshieldcart.com", "Admin").text).toContain("SMTP email is working");
    const r = resetMail({ siteUrl: "https://www.lockshieldcart.com", name: "Omar", url: "https://www.lockshieldcart.com/admin/reset-password/?token=abc" });
    expect(r.text).toContain("expires in 1 hour");
    expect(r.html).toContain("token=abc");
  });
});
