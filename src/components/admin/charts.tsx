"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { aed } from "@/core/money";
import { areaPath, donutDash, donutSegments, normalizeDonutRows, seriesPoints, shouldCountUp, smoothPath } from "@/core/chart-math";
const nice = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const CHART_COLORS = ["#d3131f", "#0f766e", "#1d5fbf", "#b45309", "#6d28d9", "#0a5c3c", "#be185d", "#475569"];
const EmptyChart = ({ text, compact = false }: { text: string; compact?: boolean }) => <div className={`grid place-items-center rounded-xl border border-dashed border-line bg-soft/60 px-4 text-center text-sm text-mut ${compact ? "min-h-16 py-3" : "min-h-28 py-5"}`}>{text}</div>;
const TableFallback = ({ rows }: { rows: [string, string][] }) => rows.length ? <details className="mt-1.5 text-sm"><summary className="inline-flex min-h-8 items-center text-mut underline-offset-3 hover:underline">Show as a table</summary><table className="mt-1 w-full max-w-xs"><tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row" className="py-0.5 text-left font-normal">{k}</th><td className="text-right font-medium">{v}</td></tr>)}</tbody></table></details> : null;

/** KPI number. Small values never count up (a screenshot must not show 1 for a real 2); larger values count quickly and always land exactly on the final value. Screen readers always get the final value. */
export function CountUp({ value, format = "count" }: { value: number; format?: "count" | "aed" }) {
  const [shown, setShown] = useState(value), raf = useRef(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !shouldCountUp(value, format)) { setShown(value); return; }
    const t0 = performance.now(), dur = 350;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setShown(k >= 1 ? value : Math.round(value * (1 - (1 - k) ** 3))); if (k < 1) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, format]);
  const show = (n: number) => (format === "aed" ? aed(n) : n.toLocaleString("en-US"));
  return <span><span className="sr-only">{show(value)}</span><span aria-hidden>{show(shown)}</span></span>;
}

/** Smooth area chart (money per day): gradient fill, line draws in, hover/tap/arrow-key crosshair. */
export function AreaChart({ days, unit, format = "aed", empty, color = "#d3131f", compactEmpty = false }: { days: { day: string; n: number }[]; unit: string; format?: "count" | "aed"; empty?: string; color?: string; compactEmpty?: boolean }) {
  const [at, set] = useState(days.length - 1), gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const show = (n: number) => (format === "aed" ? aed(n) : String(n));
  if (empty && days.every((d) => !d.n)) return <EmptyChart text={empty} compact={compactEmpty} />;
  const W = 640, H = 190, PAD = 10, { pts, max } = seriesPoints(days.map((d) => d.n), W, H, PAD);
  const cur = days[at], cp = pts[at], peak = Math.max(0, ...days.map((d) => d.n)), avg = days.length ? days.reduce((s, d) => s + d.n, 0) / days.length : 0;
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); set(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - r.left) / r.width) * (days.length - 1))))); };
  return <figure className="relative">
    <p aria-live="polite" className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm"><strong className="text-base">{show(cur?.n ?? 0)}</strong><span className="text-mut">{`${unit} on ${cur ? nice(cur.day) : ""}`}</span><span className="ml-auto text-mut">{`best day ${show(peak)} · daily average ${show(Math.round(avg))}`}</span></p>
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full touch-pan-y sm:h-40" role="group" aria-label={`${unit} per day. Use left and right arrow keys.`} tabIndex={0} onPointerMove={move} onPointerLeave={() => set(days.length - 1)} onKeyDown={(e) => { const s = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (s) { e.preventDefault(); set(Math.max(0, Math.min(days.length - 1, at + s))); } }}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".32" /><stop offset="100%" stopColor={color} stopOpacity=".02" /></linearGradient></defs>
      {[0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={PAD} x2={W - PAD} y1={H - PAD - f * (H - PAD * 2)} y2={H - PAD - f * (H - PAD * 2)} stroke="#e6e6eb" strokeDasharray="3 5" /><text x={PAD} y={H - PAD - f * (H - PAD * 2) - 4} fontSize="11" fill="#5b5e67">{show(Math.round(max * f))}</text></g>)}
      <path className="chart-area" d={areaPath(pts, H - PAD)} fill={`url(#${gid})`} />
      <path className="chart-line" pathLength={1} d={smoothPath(pts)} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      {cp && <g className="chart-cross"><line x1={cp.x} x2={cp.x} y1={PAD} y2={H - PAD} stroke={color} strokeOpacity=".45" strokeDasharray="3 4" /><circle cx={cp.x} cy={cp.y} r="5" fill="#fff" stroke={color} strokeWidth="2.5" /></g>}
    </svg>
    <figcaption className="flex justify-between text-sm text-mut"><span>{days[0] && nice(days[0].day)}</span><span>{days.length > 2 && nice(days[Math.floor(days.length / 2)]!.day)}</span><span>{days.length > 1 && nice(days.at(-1)!.day)}</span></figcaption>
    <TableFallback rows={days.filter((d) => d.n).map((d) => [nice(d.day), show(d.n)])} />
  </figure>;
}

/** One rounded gradient bar per day. Hover, tap or arrow keys read a day. A table holds the same numbers. */
export function DayBars({ days, unit, format = "count", empty, color = "#0f766e", compactEmpty = false }: { days: { day: string; n: number }[]; unit: string; format?: "count" | "aed"; empty?: string; color?: string; compactEmpty?: boolean }) {
  const [at, set] = useState(days.length - 1), max = Math.max(1, ...days.map((d) => d.n)), cur = days[at];
  const show = (n: number) => (format === "aed" ? aed(n) : String(n));
  if (empty && days.every((d) => !d.n)) return <EmptyChart text={empty} compact={compactEmpty} />;
  return <figure><p aria-live="polite" className="mb-1 text-sm"><strong className="text-base">{show(cur?.n ?? 0)}</strong>{" "}<span className="text-mut">{`${format === "aed" ? "" : `${unit} `}on ${cur ? nice(cur.day) : ""}`}</span></p>
    <div role="group" aria-label={`${unit} per day`} className="flex h-28 items-end gap-px border-b border-line bg-[repeating-linear-gradient(to_top,transparent_0,transparent_31px,#eef0f3_31px,#eef0f3_32px)]" onMouseLeave={() => set(days.length - 1)} onKeyDown={(e) => { const s = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (s) { e.preventDefault(); const n = Math.min(days.length - 1, Math.max(0, at + s)); set(n); (e.currentTarget.children[n] as HTMLElement).focus(); } }}>{days.map((d, i) => <button key={d.day} type="button" tabIndex={i === at ? 0 : -1} aria-label={`${nice(d.day)}: ${show(d.n)}${format === "aed" ? "" : ` ${unit}`}`} title={`${nice(d.day)}: ${show(d.n)}`} onMouseEnter={() => set(i)} onFocus={() => set(i)} onClick={() => set(i)} className="flex h-full min-w-0 flex-1 items-end justify-center px-px focus-visible:outline-offset-0"><span className="bar-y w-full max-w-6 rounded-t-md transition-opacity duration-150" style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : 2, background: `linear-gradient(to top, ${color}99, ${color})`, opacity: i === at ? 1 : 0.55, animationDelay: `${Math.min(i, 14) * 22}ms` }} /></button>)}</div>
    <figcaption className="mt-1 flex justify-between text-sm text-mut"><span>{days[0] && nice(days[0].day)}</span><span>{`most in a day: ${show(Math.max(0, ...days.map((d) => d.n)))}`}</span><span>{days.length > 1 && nice(days.at(-1)!.day)}</span></figcaption>
    <TableFallback rows={days.filter((d) => d.n).map((d) => [nice(d.day), show(d.n)])} /></figure>;
}

/** Donut with centre total and a written legend, so colour carries no meaning alone. */
export function Donut({ rows: input, empty = "No data yet", centreLabel = "total", compactEmpty = false }: { rows: { label: string; n: number; href?: string }[]; empty?: string; centreLabel?: string; compactEmpty?: boolean }) {
  const rows = normalizeDonutRows(input);
  const [hot, setHot] = useState(-1), [phase, setPhase] = useState(0), total = rows.reduce((s, r) => s + r.n, 0), segs = donutSegments(rows.map((r) => r.n));
  /* Segment circles are inserted only after hydration (phase 1, zero dash),
     then grown on the next frame (phase 2). SSR and the first client render
     therefore contain the identical track/centre/legend and no segment node
     whose presence could differ if refreshed data lands during hydration. */
  useEffect(() => { let inner = 0; const outer = requestAnimationFrame(() => { setPhase(1); inner = requestAnimationFrame(() => setPhase(2)); }); return () => { cancelAnimationFrame(outer); cancelAnimationFrame(inner); }; }, []);
  if (!total) return <EmptyChart text={empty} compact={compactEmpty} />;
  const R = 52, C = 2 * Math.PI * R;
  return <div className="flex flex-wrap items-center gap-4">
    <div className="relative size-28 shrink-0"><svg viewBox="0 0 140 140" className="size-28 -rotate-90"  role="img" aria-label={`${centreLabel} ${total}: ${rows.map((r) => `${r.label} ${r.n}`).join(", ")}`}>
      <circle cx="70" cy="70" r={R} fill="none" stroke="#eef0f3" strokeWidth="17" />
      {phase > 0 && segs.map((s, i) => <circle key={rows[i]!.label} className="donut-seg" cx="70" cy="70" r={R} fill="none" stroke={CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={hot === i ? 21 : 17} strokeDasharray={donutDash(s, C, phase > 1)} strokeDashoffset={-Math.round(s.start * C * 100) / 100} style={{ animationDelay: `${i * 70}ms`, transitionDelay: `${i * 70}ms`, pointerEvents: s.length > 0 ? undefined : "none" }} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(-1)}><title>{`${rows[i]!.label}: ${rows[i]!.n}`}</title></circle>)}
    </svg><div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div className="max-w-24"><strong className="block text-xl leading-none">{hot >= 0 ? rows[hot]!.n : total}</strong><span className="block truncate text-xs text-mut">{hot >= 0 ? rows[hot]!.label : centreLabel}</span></div></div></div>
    <ul className="min-w-44 flex-1 space-y-1">{rows.map((r, i) => <li key={r.label} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(-1)} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm transition-colors ${hot === i ? "bg-soft" : ""} ${r.n ? "" : "opacity-55"}`}><span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />{r.href ? <Link href={r.href} className="min-w-0 flex-1 truncate underline-offset-3 hover:underline">{r.label}</Link> : <span className="min-w-0 flex-1 truncate" title={r.label}>{r.label}</span>}<strong>{r.n}</strong><span className="w-10 text-right text-mut">{Math.round((r.n / total) * 100)}%</span></li>)}</ul>
  </div>;
}

/** Horizontal bars with every value written out. Optional per-row colour. */
export function Bars({ rows, empty = "No data yet", format = "count", compactEmpty = false, wrapLabels = false }: { rows: { label: string; n: number; note?: string; href?: string; color?: string }[]; empty?: string; format?: "count" | "aed"; compactEmpty?: boolean; wrapLabels?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length || rows.every((r) => !r.n)) return <EmptyChart text={empty} compact={compactEmpty} />;
  return <ul className="flex flex-col gap-1.5">{rows.map((r, i) => { const color = r.color ?? CHART_COLORS[i % CHART_COLORS.length]!, labelCls = wrapLabels ? "min-w-0 leading-snug break-words" : "min-w-0 truncate"; return <li key={r.label} className={`group ${r.n ? "" : "opacity-55"}`}>
    <div className="mb-0.5 flex items-start justify-between gap-3 text-sm">{r.href ? <Link href={r.href} className={`${labelCls} underline-offset-3 hover:underline`}>{r.label}</Link> : <span className={labelCls} title={r.label}>{r.label}</span>}<span className="shrink-0"><strong className="font-semibold">{format === "aed" ? aed(r.n) : r.n.toLocaleString("en-US")}</strong>{r.note && <span className="text-mut">{` ${r.note}`}</span>}</span></div>
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-soft"><span className="bar-x block h-full rounded-full transition-[filter] group-hover:brightness-110" style={{ width: `${Math.max(r.n ? 2 : 0, (r.n / max) * 100)}%`, background: `linear-gradient(to right, ${color}99, ${color})`, animationDelay: `${Math.min(i, 8) * 45}ms` }} /></span></li>; })}</ul>;
}

/** Funnel steps: slim track, count beside the label, zero stays muted (no coloured sliver). */
export function Funnel({ rows, empty = "No data yet", compactEmpty = false }: { rows: { label: string; n: number; note?: string; href?: string }[]; empty?: string; compactEmpty?: boolean }) {
  const first = Math.max(1, rows[0]?.n ?? 0);
  if (!rows.length || rows.every((r) => !r.n)) return <EmptyChart text={empty} compact={compactEmpty} />;
  return <ol className="flex flex-col gap-2.5">{rows.map((r, i) => { const color = CHART_COLORS[[5, 2, 3, 0][i % 4]]!; return <li key={r.label} className={r.n ? "" : "opacity-60"}>
    <div className="mb-1 flex items-baseline gap-2 text-sm"><span className="min-w-0 flex-1 font-medium break-words">{r.href ? <Link href={r.href} className="underline-offset-3 hover:underline">{r.label}</Link> : r.label}</span><strong className="shrink-0 font-semibold tabular-nums">{r.n.toLocaleString("en-US")}</strong>{r.note && <span className="w-24 shrink-0 text-right text-xs leading-snug break-words text-mut">{r.note}</span>}</div>
    <span aria-hidden className="block h-2 overflow-hidden rounded-full bg-soft">{r.n > 0 && <span className="bar-x block h-full rounded-full" style={{ width: `${Math.min(100, Math.max(3, (r.n / first) * 100))}%`, background: `linear-gradient(to right, ${color}99, ${color})`, animationDelay: `${i * 60}ms` }} />}</span></li>; })}</ol>;
}
