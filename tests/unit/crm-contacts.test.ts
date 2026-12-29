import { describe, expect, it } from "vitest";
import { clampProbability, csvCell, csvObjects, fieldKey, inSegment, normalizeTags, weightedFils } from "@/core/crm-plus";
import { fromDay, todayDubai } from "@/core/dates";
import { aed, toFils } from "@/core/money";
import { toE164 } from "@/core/phone";

/* Pure rules the contacts/deals CRM relies on. The server actions add role,
   own-only and database checks around these; those need a signed-in staff
   account and are checked by hand on localhost. */
describe("contacts and deals rules", () => {
  it("reads import columns by key, including custom fields and owner_email", () => {
    const { headers, rows } = csvObjects("Name,Phone,Company,Tags,Consent,Owner Email,AMC Expiry\nAli,0501234567,\"ABC, Trading\",vip;amc,opted-in,hr@x.ae,2027-01-31");
    expect(headers).toEqual(["name", "phone", "company", "tags", "consent", "owner_email", "amc_expiry"]);
    expect(rows[0]).toMatchObject({ company: "ABC, Trading", consent: "opted-in", amc_expiry: "2027-01-31" });
    expect(fieldKey("AMC Expiry")).toBe("amc_expiry");
  });
  it("dedupe key is the E.164 phone, however it was typed", () => {
    expect(toE164("050 123 4567")).toBe("+971501234567");
    expect(toE164("+971501234567")).toBe("+971501234567");
    expect(toE164("971501234567")).toBe("+971501234567");
    expect(toE164("123")).toBeNull();
  });
  it("tags normalize once and segments need every tag", () => {
    expect(normalizeTags("VIP, Fire Alarm; vip")).toEqual(["vip", "fire-alarm"]);
    const c = { tags: ["vip", "amc"], emirate: "Dubai", ownerId: "s1", company: "ABC Trading", consent: { whatsapp: "opted-in" as const, source: "form", at: null, by: null } };
    expect(inSegment(c, { tags: ["vip", "amc"], emirate: "Dubai", ownerId: "s1", consent: "opted-in", company: "abc" })).toBe(true);
    expect(inSegment(c, { tags: ["vip", "hotel"] })).toBe(false);
    expect(inSegment({ ...c, consent: undefined }, { consent: "unknown" })).toBe(true);
    expect(inSegment({ ...c, consent: undefined }, { consent: "opted-in" })).toBe(false);
  });
  it("deal value is fils, chance is 0-100, weighted rounds to fils", () => {
    expect(toFils("12,500.50")).toBe(1250050);
    expect(toFils("")).toBeNull();
    expect(toFils("-5")).toBeNull();
    expect(clampProbability(140)).toBe(100);
    expect(clampProbability(-3)).toBe(0);
    expect(weightedFils(1250050, 40)).toBe(500020);
    expect(weightedFils(null, 40)).toBe(0);
    expect(aed(500020)).toBe("AED 5,000.20");
  });
  it("expected close is a real Dubai date and today is not past", () => {
    expect(fromDay("2027-01-31", "12:00")?.toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" })).toBe("2027-01-31");
    expect(todayDubai(new Date("2026-12-29T20:30:00Z"))).toBe("2026-12-30");
    expect("2026-12-29" < todayDubai(new Date("2026-12-29T20:30:00Z"))).toBe(true);
  });
  it("export cells cannot become spreadsheet formulas", () => {
    expect(csvCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvCell("+971501234567")).toBe("+971501234567");
    expect(csvCell('a"b,c')).toBe('"a""b,c"');
  });
});
