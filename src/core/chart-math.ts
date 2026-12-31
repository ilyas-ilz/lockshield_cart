/** Pure chart geometry for the admin dashboard. No DOM, unit-tested. */
export type Pt = { x: number; y: number };
/** Round a maximum up to a friendly axis top (1/2/5 × 10^k). */
export function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v)), m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
/** Catmull-Rom → cubic Bézier smooth path through points. */
export function smoothPath(pts: Pt[]): string {
  if (!pts.length) return "";
  if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;
  let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!, p1 = pts[i]!, p2 = pts[i + 1]!, p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
    const lo = Math.min(p1.y, p2.y), hi = Math.max(p1.y, p2.y), keep = (y: number) => Math.max(lo, Math.min(hi, y)); // never swings past its two days, so a chart cannot dip below zero
    d += ` C ${r(c1x)} ${r(keep(c1y))}, ${r(c2x)} ${r(keep(c2y))}, ${r(p2.x)} ${r(p2.y)}`;
  }
  return d;
}
const r = (n: number) => Math.round(n * 100) / 100;
/** Smooth line closed down to the baseline, for the gradient area fill. */
export function areaPath(pts: Pt[], baseY: number): string {
  if (!pts.length) return "";
  return `${smoothPath(pts)} L ${r(pts.at(-1)!.x)} ${baseY} L ${r(pts[0]!.x)} ${baseY} Z`;
}
/** Points for a day series inside a w×h box with padding. */
export function seriesPoints(values: number[], w: number, h: number, pad = 6): { pts: Pt[]; max: number } {
  const max = niceMax(Math.max(0, ...values));
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  return { max, pts: values.map((v, i) => ({ x: r(pad + i * step), y: r(h - pad - (v / max) * (h - pad * 2)) })) };
}
/** True only when two day series have the same days and values, so the dashboard can show one combined graph instead of the same bars twice. */
export const sameDaySeries = (a: { day: string; n: number }[], b: { day: string; n: number }[]) => a.length === b.length && a.every((x, i) => x.day === b[i]?.day && x.n === b[i]?.n);
/** Small KPI values must read correctly at first glance: no count-up that can be screenshotted as 1 when the real value is 2. Money values are fils, so AED 100 and under is also shown at once. */
export const shouldCountUp = (value: number, format: "count" | "aed" = "count") => Math.abs(value) > (format === "aed" ? 10_000 : 10);
export type Segment = { frac: number; start: number; length: number };
/** Merge duplicate labels and order rows deterministically (count, then label),
    so aggregation order can never change segment/legend order between renders. */
export function normalizeDonutRows<T extends { label: string; n: number }>(rows: T[]): T[] {
  const byLabel = new Map<string, T>();
  for (const row of rows) { const n = Math.max(0, row.n), prev = byLabel.get(row.label); byLabel.set(row.label, prev ? { ...prev, n: prev.n + n } : { ...row, n }); }
  return [...byLabel.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}
/** Deterministic SVG dash value. Before mount every segment is exactly zero on
    both server and first client render; after mount it animates to its real length. */
export const donutDash = (segment: Segment, circumference: number, shown: boolean) =>
  `${shown ? r(segment.length * circumference) : 0} ${r(circumference)}`;
/** Donut segments as fractions of the circle; gap is taken off each length. */
export function donutSegments(values: number[], gap = 0.012): Segment[] {
  const total = values.reduce((s, v) => s + Math.max(0, v), 0);
  if (!total) return values.map(() => ({ frac: 0, start: 0, length: 0 }));
  let at = 0;
  return values.map((v) => {
    const frac = Math.max(0, v) / total, seg = { frac, start: at, length: Math.max(0, frac - (frac > gap ? gap : 0)) };
    at += frac;
    return seg;
  });
}
