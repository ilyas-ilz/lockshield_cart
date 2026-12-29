import { toE164 } from "./phone";
import { splitSpecs } from "./shelf";

/** Launch-readiness verdicts. "Check manually" means code can see a value but cannot
    prove it is the owner's real/confirmed one (built-in default, partial setup, or a
    claim whose terms only the owner can approve). Nothing here invents a value. */
export type ReadinessStatus = "Done" | "Missing" | "Check manually" | "Deferred — owner decision";
export type ReadinessItem = { group: string; label: string; detail: string; status: ReadinessStatus; href: string; fix: string };

export const blank = (v: string | null | undefined) => !v || !v.trim();

/** A saved value that is still the built-in starting value is not proof the owner
    confirmed it: saving any one Settings form inserts defaults for the rest. */
export function textStatus(value: string | null | undefined, builtInDefault?: string): ReadinessStatus {
  if (blank(value)) return "Missing";
  if (builtInDefault !== undefined && value!.trim() === builtInDefault.trim()) return "Check manually";
  return "Done";
}

export function phoneStatus(value: string | null | undefined, builtInDefault?: string): ReadinessStatus {
  if (blank(value)) return "Missing";
  if (!toE164(value!)) return "Check manually";
  return textStatus(value, builtInDefault);
}

/** UAE TRN: 15 digits (same rule the Settings form enforces). The value itself is
    never shown in the readiness panel. */
export function trnStatus(value: string | null | undefined): ReadinessStatus {
  if (blank(value)) return "Missing";
  return /^\d{15}$/.test(value!.replace(/\s/g, "")) ? "Done" : "Check manually";
}

/** Env presence by name only. Partial setup is Missing, with the missing names listed
    by the caller; secret values are never read into the panel. */
export const envStatus = (missingNames: string[]): ReadinessStatus => (missingNames.length ? "Missing" : "Done");

export function countStatus(missing: number, total: number): ReadinessStatus {
  if (total <= 0) return "Check manually";
  return missing > 0 ? "Missing" : "Done";
}

export const countDetail = (missing: number, total: number, noun: string) =>
  total <= 0 ? `No ${noun} found yet` : `${missing.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} ${noun} still need this`;

/** Optional custom Pipeline labels live in Settings. Absence is a choice to check,
    never a launch failure; matching ignores case and surrounding spaces. */
export const customStageStatus = (stages: string[] | null | undefined, label: string): ReadinessStatus =>
  (stages ?? []).some((s) => s.trim().toLowerCase() === label.trim().toLowerCase()) ? "Done" : "Check manually";

/** Specs are not a separate field: the product page/compare table read "Label: value"
    lines out of the full description, and splitSpecs only keeps them at 3+ lines.
    Data-quality "no specs" uses exactly that rule, so the count matches what
    customers can actually see. */
export const hasSpecs = (descriptionHtml: string | null | undefined) =>
  !!descriptionHtml && splitSpecs(descriptionHtml).rows.length > 0;

export type TestOrderLike = { name?: string; company?: string; email?: string; notes?: string };
const TEST_WORD = /\b(test|testing|demo|dummy|sample)\b/i;
const TEST_EMAIL = /(^test@|@example\.|@test\.)/i;
/** Conservative "possible test order" reasons. A match is a prompt to check by hand,
    never proof: a real customer can ask for a sample. */
export function testOrderReasons(c: TestOrderLike): string[] {
  const out: string[] = [];
  for (const [where, v] of [["name", c.name], ["company", c.company], ["note", c.notes]] as const)
    if (v && TEST_WORD.test(v)) out.push(`“${v.match(TEST_WORD)![0].toLowerCase()}” in the ${where}`);
  if (c.email && TEST_EMAIL.test(c.email)) out.push("test-looking email address");
  return [...new Set(out)];
}
/** Mongo filter matching the same words as testOrderReasons (status is added by the caller). */
export const testOrderFilter = () => ({
  $or: [
    { "contact.name": TEST_WORD }, { "contact.company": TEST_WORD }, { "contact.notes": TEST_WORD },
    { "contact.email": TEST_EMAIL },
  ],
});

export const readinessSummary = (items: Pick<ReadinessItem, "status">[]) => ({
  done: items.filter((i) => i.status === "Done").length,
  missing: items.filter((i) => i.status === "Missing").length,
  check: items.filter((i) => i.status === "Check manually").length,
  deferred: items.filter((i) => i.status === "Deferred — owner decision").length,
});
