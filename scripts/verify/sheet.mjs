// node scripts/verify/sheet.mjs out.png height a.png b.png ... places pictures side by side
import sharp from "sharp";
const [out, h, ...f] = process.argv.slice(2), H = Number(h); let x = 0; const parts = [];
for (const n of f) { const [file, top = "0", w = "390"] = n.split("@"), b = await sharp(".data/shots/" + file).resize({ width: Number(w) }).toBuffer(), m = await sharp(b).metadata(), t = Math.min(Number(top), m.height - 10); parts.push({ input: await sharp(b).extract({ left: 0, top: t, width: m.width, height: Math.min(H, m.height - t) }).toBuffer(), left: x, top: 0 }); x += m.width + 14; }
await sharp({ create: { width: x, height: H, channels: 3, background: "#777" } }).composite(parts).png().toFile(".data/shots/" + out);
