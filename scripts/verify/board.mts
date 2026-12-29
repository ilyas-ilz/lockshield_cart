// puts screenshots side by side: board.mts out.png cropHeight a.png b.png ...
import sharp from "sharp"; const [out, h, ...f] = process.argv.slice(2); let x = 0; const parts = [];
for (const p of f) { const m = await sharp(p).metadata(); const buf = await sharp(p).extract({ left: 0, top: 0, width: m.width!, height: Math.min(m.height!, +h!) }).toBuffer(); parts.push({ input: buf, left: x, top: 0 }); x += m.width! + 40; }
const full = await sharp({ create: { width: x, height: +h!, channels: 3, background: "#3355aa" } }).composite(parts).png().toBuffer(); await sharp(full).resize({ width: Math.min(x, 2000) }).png().toFile(out!);
