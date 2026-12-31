/** A QR code as an SVG picture, for text up to about 420 letters. Drawn here, so a secret never travels to another website. Follows ISO 18004: bytes, error level L, versions 1 to 13. */
const DATA = [0, 19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428], ECC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26], BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62]];
const mul = (a: number, b: number) => { let r = 0; for (let i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11d); r ^= ((b >>> i) & 1) * a; } return r; };
function remainder(data: number[], n: number) {
  const g = Array<number>(n).fill(0); g[n - 1] = 1; let root = 1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { g[j] = mul(g[j]!, root); if (j + 1 < n) g[j]! ^= g[j + 1]!; } root = mul(root, 2); }
  const r = Array<number>(n).fill(0); for (const b of data) { const f = b ^ r.shift()!; r.push(0); g.forEach((c, i) => { r[i]! ^= mul(c, f); }); } return r;
}
export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)], v = DATA.findIndex((d, i) => i > 0 && bytes.length + (i > 9 ? 3 : 2) <= d); if (v < 0) throw new Error("Too long for a QR code");
  const bits: number[] = [], put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); }; put(4, 4); put(bytes.length, v > 9 ? 16 : 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, DATA[v]! * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const words: number[] = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(""), 2)); for (let p = 0xec; words.length < DATA[v]!; p ^= 0xec ^ 0x11) words.push(p);
  const nb = BLOCKS[v]!, short = Math.floor(DATA[v]! / nb), long = DATA[v]! % nb, blocks: number[][] = []; for (let i = 0, k = 0; i < nb; i++) { const l = short + (i >= nb - long ? 1 : 0); blocks.push(words.slice(k, k + l)); k += l; }
  const ecc = blocks.map((b) => remainder(b, ECC[v]!)), out: number[] = []; for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) out.push(b[i]!); for (let i = 0; i < ECC[v]!; i++) for (const e of ecc) out.push(e[i]!);
  const size = v * 4 + 17, m = Array.from({ length: size }, () => Array<boolean>(size).fill(false)), fixed = m.map((r) => [...r]), set = (x: number, y: number, on: boolean) => { m[y]![x] = on; fixed[y]![x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4); }
  const at = ALIGN[v]!, last = at.length - 1; at.forEach((y, i) => at.forEach((x, j) => { if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const on = ((b >>> i) & 1) === 1, p = size - 11 + (i % 3), q = Math.floor(i / 3); set(p, q, on); set(q, p, on); } }
  /* Mask 0 always reads fine for text this short, so no other mask is tried. */
  const f = 1 << 3; let r = f; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((f << 10) | r) ^ 0x5412, bit = (i: number) => ((b >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i)); for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true);
  let k = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let s = 0; s < size; s++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - s : s; if (!fixed[y]![x]) { const on = k < out.length * 8 && ((out[k >>> 3]! >>> (7 - (k & 7))) & 1) === 1; k++; m[y]![x] = on !== ((x + y) % 2 === 0); } } }
  return m;
}
export function qrSvg(text: string) { const m = qrMatrix(text), n = m.length + 8; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path d="${m.flatMap((r, y) => r.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join("")}"/></svg>`; }
