/** The business runs on Dubai time (UTC+4, no summer time). */
const H4 = 4 * 3600_000, DAY = 86_400_000;
const local = (d: Date) => new Date(d.getTime() + H4);
export const dayStart = (d = new Date()) => { const l = local(d); return new Date(Date.UTC(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate()) - H4); };
/** A greeting that fits the time in Dubai. */
export const hello = (d = new Date()) => { const h = local(d).getUTCHours(); return h >= 4 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening"; };
export const ymOf = (d = new Date()) => local(d).toISOString().slice(0, 7);
/** "2026-12" becomes the first moment of that month and of the next one. */
export function month(ym?: string) { const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym ?? ""), y = m ? Number(m[1]) : Number(ymOf().slice(0, 4)), n = m ? Number(m[2]) : Number(ymOf().slice(5)); return { ym: `${y}-${String(n).padStart(2, "0")}`, from: new Date(Date.UTC(y, n - 1, 1) - H4), to: new Date(Date.UTC(y, n, 1) - H4), label: new Date(Date.UTC(y, n - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) }; }
export const shiftMonth = (ym: string, by: number) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7); };
/** A date box value plus an optional time, read as Dubai time. Empty or wrong input gives null. */
export function fromDay(day: string, time = "09:00") { const d = new Date(`${day}T${time}:00+04:00`); return /^\d{4}-\d\d-\d\d$/.test(day) && !Number.isNaN(d.getTime()) ? d : null; }
/** Today in Dubai as a date box value, 2026-12-31. */
export const todayDubai = (now = new Date()) => local(now).toISOString().slice(0, 10);
/** A due moment is past once it is more than a minute behind now, so a time picked
    for "now" does not fail while the form is being sent. */
export const isPastDue = (at: Date, now = new Date()) => at.getTime() < now.getTime() - 60_000;
/** The plain refusal for a newly set past due date or follow-up, or null when it is fine. */
export const pastDueError = (at: Date | null, now = new Date()) => (at && isPastDue(at, now) ? "Choose today or a future date" : null);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
/** Days of a month for charts, up to today. */
export function daysOf(ym: string, now = new Date()) { const { from, to } = month(ym), out: string[] = []; for (let t = from.getTime(); t < to.getTime() && t <= now.getTime(); t += DAY) out.push(new Date(t + H4).toISOString().slice(0, 10)); return out; }
/** Minutes inside shop hours (09:00 to 20:00, not Sunday), so nobody is chased for a message that came at night. */
export function workMinutes(from: Date, to: Date) { let sum = 0; for (let d = dayStart(from); d < to; d = addDays(d, 1)) { if (local(d).getUTCDay() === 0) continue; const a = Math.max(from.getTime(), d.getTime() + 9 * 3600_000), b = Math.min(to.getTime(), d.getTime() + 20 * 3600_000); if (b > a) sum += b - a; } return Math.floor(sum / 60_000); }

/** Dashboard periods. Pure helpers live here so unit tests need no database. */
export type RangeKey = "today" | "7d" | "30d" | "month";
export const RANGES: { key: RangeKey; label: string }[] = [{ key: "today", label: "Today" }, { key: "7d", label: "Last 7 days" }, { key: "30d", label: "Last 30 days" }, { key: "month", label: "This month" }];
export const parseRange = (v: string | string[] | undefined): RangeKey => (v === "today" || v === "7d" || v === "30d" || v === "month" ? v : "30d");
/** Current period [from, to) and the period before it. Month compares with the previous calendar month; today with yesterday; 7/30 days with the same number of days just before. */
export function periodFor(key: RangeKey, now = new Date()) {
  const today = dayStart(now), tomorrow = addDays(today, 1);
  const span = key === "today" ? 1 : key === "7d" ? 7 : key === "30d" ? 30 : 0;
  const cur = key === "month" ? month(ymOf(now)) : null, prevMonth = key === "month" ? month(shiftMonth(cur!.ym, -1)) : null;
  const from = cur ? cur.from : addDays(today, -(span - 1)), to = cur ? cur.to : tomorrow;
  const prevFrom = prevMonth ? prevMonth.from : addDays(from, -span), prevTo = prevMonth ? prevMonth.to : from;
  const days: string[] = []; for (let t = from.getTime(); t < Math.min(to.getTime(), tomorrow.getTime()); t += DAY) days.push(new Date(t + H4).toISOString().slice(0, 10));
  const label = key === "today" ? "Today" : key === "7d" ? "Last 7 days" : key === "30d" ? "Last 30 days" : cur!.label;
  const phrase = key === "today" ? "Today" : key === "month" ? `In ${cur!.label} so far` : `In the last ${span} days`;
  const prevLabel = key === "today" ? "yesterday" : key === "month" ? prevMonth!.label : `the ${span} days before`;
  return { key, from, to, prevFrom, prevTo, days, label, phrase, prevLabel };
}
/** Every day in the period, with 0 where nothing happened, so graphs never skip a day. */
export const fillDays = (days: string[], rows: { day: string; n: number }[]) => { const m = new Map(rows.map((r) => [r.day, r.n])); return days.map((day) => ({ day, n: m.get(day) ?? 0 })); };
/** Plain words for a change. No percentage when the period before was zero. */
export function deltaText(now: number, before: number): string {
  if (before === 0) return now === 0 ? "Same as the period before" : "▲ New — none in the period before";
  if (now === before) return "Same as the period before";
  const pct = Math.round((Math.abs(now - before) / before) * 100);
  return now > before ? `▲ ${pct}% more than the period before` : `▼ ${pct}% less than the period before`;
}
/** Percent of the previous funnel step, or null when that step is empty. Can pass 100%: stages are where enquiries stand now, not a history. */
export const funnelPct = (n: number, prev: number) => (prev === 0 ? null : Math.round((n / prev) * 100));
