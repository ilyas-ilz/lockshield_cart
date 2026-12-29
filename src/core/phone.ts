/** Returns E.164 (+9715…) or null. Bare local numbers are treated as UAE. */
export function toE164(input: string): string | null {
  let d = input.trim().replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "971" + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = "971" + d;
  if (d.startsWith("9710")) d = "971" + d.slice(4);
  if (d.startsWith("971")) return /^971(5\d{8}|[2-9]\d{7})$/.test(d) ? "+" + d : null;
  return /^[1-9]\d{7,14}$/.test(d) ? "+" + d : null;
}
