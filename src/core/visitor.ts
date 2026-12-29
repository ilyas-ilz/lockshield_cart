/** One home or office line owns a whole block of new-style (IPv6) addresses, so the block counts as one visitor. */
export function visitorKey(ip: string) {
  const a = ip.trim().toLowerCase().replace(/%.*$/, ""); if (!a.includes(":")) return a.slice(0, 45);
  const v4 = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)?.[1]; if (v4) return v4;
  const [head = "", tail] = a.split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [], all = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "").slice(0, 4)).join(":") + "::";
}
/** Counts in memory, so it costs nothing. Good for slowing robots down; each server keeps its own count. */
export function counter(limit: number, windowMs: number, max = 5000) {
  const seen = new Map<string, { n: number; end: number }>();
  return (key: string, now = Date.now()) => {
    const x = seen.get(key); if (x && x.end > now) return ++x.n <= limit;
    if (seen.size >= max) { for (const [k, v] of seen) if (v.end <= now) seen.delete(k); if (seen.size >= max) seen.clear(); }
    seen.set(key, { n: 1, end: now + windowMs }); return true;
  };
}
