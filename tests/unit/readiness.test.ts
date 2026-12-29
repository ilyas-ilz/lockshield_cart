import { describe, expect, it } from "vitest";
import { countStatus, customStageStatus, hasSpecs, phoneStatus, readinessSummary, testOrderReasons, textStatus, trnStatus } from "@/core/readiness";

describe("readiness statuses", () => {
  it("blank is missing, a built-in default is only check-manually", () => {
    expect(textStatus("")).toBe("Missing");
    expect(textStatus("  ")).toBe("Missing");
    expect(textStatus("Mon to Fri", "Mon to Fri")).toBe("Check manually");
    expect(textStatus("Mon to Sat 8 to 5", "Mon to Fri")).toBe("Done");
    expect(textStatus("Real Legal Name LLC")).toBe("Done");
  });
  it("TRN needs 15 digits", () => {
    expect(trnStatus("")).toBe("Missing");
    expect(trnStatus("12345")).toBe("Check manually");
    expect(trnStatus("100000000000003")).toBe("Done");
    expect(trnStatus("100 0000 0000 0003")).toBe("Done");
  });
  it("phone must parse and not be the default", () => {
    expect(phoneStatus("")).toBe("Missing");
    expect(phoneStatus("not a phone")).toBe("Check manually");
    expect(phoneStatus("+971500000000", "+971500000000")).toBe("Check manually");
    expect(phoneStatus("+971501234567", "+971500000000")).toBe("Done");
  });
  it("counts: gaps are missing, empty catalogue is check-manually", () => {
    expect(countStatus(0, 10)).toBe("Done");
    expect(countStatus(3, 10)).toBe("Missing");
    expect(countStatus(0, 0)).toBe("Check manually");
  });
  it("optional custom stage absence is check-manually, not missing", () => {
    expect(customStageStatus([], "Qualified")).toBe("Check manually");
    expect(customStageStatus(undefined, "Qualified")).toBe("Check manually");
    expect(customStageStatus([" qualified "], "Qualified")).toBe("Done");
  });
  it("deferred is not counted as missing", () => {
    expect(readinessSummary([{ status: "Done" }, { status: "Missing" }, { status: "Check manually" }, { status: "Deferred — owner decision" }]))
      .toEqual({ done: 1, missing: 1, check: 1, deferred: 1 });
  });
});

describe("hasSpecs", () => {
  it("needs 3+ Label: value lines, like the product page", () => {
    expect(hasSpecs("")).toBe(false);
    expect(hasSpecs(null)).toBe(false);
    expect(hasSpecs("<p>A good extinguisher for offices.</p>")).toBe(false);
    expect(hasSpecs("<ul><li>Material: steel</li><li>Weight: 6 kg</li></ul>")).toBe(false);
    expect(hasSpecs("<ul><li>Material: steel</li><li>Weight: 6 kg</li><li>Class: ABC</li></ul>")).toBe(true);
  });
});

describe("testOrderReasons", () => {
  it("flags test-looking details with reasons", () => {
    expect(testOrderReasons({ name: "Test Order" })).toEqual(["“test” in the name"]);
    expect(testOrderReasons({ company: "Demo LLC", email: "a@example.com" })).toEqual(["“demo” in the company", "test-looking email address"]);
    expect(testOrderReasons({ notes: "please send a sample" })).toEqual(["“sample” in the note"]);
  });
  it("does not flag ordinary customers or words containing test", () => {
    expect(testOrderReasons({ name: "Ahmed Khan", company: "Latest Safety LLC", email: "ahmed@company.ae", notes: "Deliver to site" })).toEqual([]);
    expect(testOrderReasons({})).toEqual([]);
  });
});
