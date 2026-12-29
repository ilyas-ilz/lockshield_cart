export type RectLike = { left: number; top: number; width: number; height: number };
export type AddedDetail = { imgSrc?: string | null; fromRect: RectLike; name: string; qty: number };
export const ADDED_EVENT = "lsc:added";
export const OPEN_CART_EVENT = "lsc:open-cart";
/** The visible cart button to fly to. On a phone the dock cart wins; on a computer the header cart wins. -1 means use the floating chip. */
export function pickTarget(rects: RectLike[], viewW: number, viewH: number): number {
  const visible = rects.map((r, i) => ({ r, i })).filter(({ r }) => r.width > 0 && r.height > 0 && r.left + r.width / 2 >= 0 && r.left + r.width / 2 <= viewW && r.top + r.height / 2 >= 0 && r.top + r.height / 2 <= viewH);
  if (!visible.length) return -1;
  const dock = visible.find(({ r }) => r.top > viewH * 0.6), head = visible.find(({ r }) => r.top <= viewH * 0.6);
  return (viewW < 1024 ? dock ?? head : head ?? dock)!.i;
}
/** Rapid adds share one toast: counts add up while the toast is still fresh. */
export function coalesceToast(prev: { count: number; at: number } | null, qty: number, now: number, windowMs = 2500): { count: number; at: number } {
  return { count: prev && now - prev.at < windowMs ? prev.count + qty : qty, at: now };
}
export const rectOf = (el: Element): RectLike => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
/** Tell the fly-to-cart layer a product was added. The cart itself is already updated before this is called. */
export function announceAdded(d: AddedDetail) { try { dispatchEvent(new CustomEvent<AddedDetail>(ADDED_EVENT, { detail: d })); } catch { /* animation only; never break adding */ } }
export function openMiniCart(opener?: HTMLElement | null) { try { dispatchEvent(new CustomEvent(OPEN_CART_EVENT, { detail: { opener: opener ?? null } })); } catch { /* header link still has its /cart/ href */ } }

/* ---- Fly-to-cart flight maths (pure, unit-tested) ---- */
/** Desktop gets a touch longer to read the arc; a phone target is closer, so it lands sooner. */
export const flightDuration = (viewW: number) => (viewW < 1024 ? 740 : 860);
/**
 * The clone's box keeps the source image's shape, capped so a big gallery photo
 * does not fly at full size. startScale makes the first frame match the source
 * on screen (capped at 240px wide) instead of popping to the capped box, and
 * endScale lands it at about 30px, roughly the cart badge.
 */
export function cloneBox(from: RectLike): { width: number; height: number; startScale: number; endScale: number } {
  const ratio = from.width > 0 && from.height > 0 ? from.height / from.width : 1;
  const width = Math.min(176, Math.max(52, from.width || 52));
  const height = Math.min(176, Math.max(40, width * ratio));
  const startScale = Math.min(from.width || width, 240) / width;
  return { width, height, startScale, endScale: 30 / width };
}
export type FlightFrame = { offset: number; x: number; y: number; scale: number; rotate: number; opacity: number; radius: number };
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (a: number, b: number, t: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
/** Gentle departure, quick middle, soft landing: smootherstep softened with a little linear so it never feels stuck at either end. */
const travel = (t: number) => 0.4 * t + 0.6 * (t * t * t * (t * (t * 6 - 15) + 10));
/** Shrink progress: holds its size early, gives most of it up late. */
const shrink = (t: number) => {
  const pts: [number, number][] = [[0, 0], [0.3, 0.1], [0.6, 0.4], [0.85, 0.78], [1, 1]];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * smooth(x0, x1, t); }
  return 1;
};
/**
 * Sampled cubic-Bezier arc from (0,0) to (dx,dy), lifted above the straight
 * line so the thumbnail rises, travels and settles into the cart. Sampling
 * (instead of two keyframes) keeps the velocity continuous — no kink where a
 * single mid keyframe used to change direction. `seed` varies rapid adds by a
 * few pixels and the tilt direction so repeats do not trace the same line.
 */
export function flightFrames(dx: number, dy: number, startScale: number, endScale: number, seed = 0): FlightFrame[] {
  const dist = Math.hypot(dx, dy);
  const vary = ((seed * 37) % 11 + 11) % 11 - 5; // -5..5, stable per clone
  const lift = Math.min(130, Math.max(36, dist * 0.18)) + vary * 2;
  const dir = seed % 2 === 0 ? -1 : 1;
  // Control points: leave upward, arrive from above the target.
  const p1 = { x: dx * 0.16 + vary * 1.5, y: dy * 0.06 - lift };
  const p2 = { x: dx * 0.72 - vary, y: dy * 0.5 - lift * 0.6 };
  const at = (u: number) => {
    const v = 1 - u;
    return {
      x: 3 * v * v * u * p1.x + 3 * v * u * u * p2.x + u * u * u * dx,
      y: 3 * v * v * u * p1.y + 3 * v * u * u * p2.y + u * u * u * dy,
    };
  };
  const logFrom = Math.log(Math.max(startScale, 0.01)), logTo = Math.log(Math.max(endScale, 0.01));
  return [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.82, 0.92, 1].map((offset) => {
    const p = offset === 0 ? { x: 0, y: 0 } : offset === 1 ? { x: dx, y: dy } : at(travel(offset));
    return {
      offset,
      x: p.x,
      y: p.y,
      // Log-space scale: equal perceived shrink per step, no sudden collapse.
      scale: Math.exp(logFrom + (logTo - logFrom) * shrink(offset)),
      // Tilt peaks mid-flight and is back to level exactly at landing.
      rotate: offset === 0 || offset === 1 ? 0 : dir * 5 * Math.sin(Math.PI * offset),
      // Fully solid until the last stretch, then melts into the badge.
      opacity: 1 - smooth(0.85, 1, offset),
      radius: 16 + (88 - 16) * smooth(0.55, 1, offset),
    };
  });
}
