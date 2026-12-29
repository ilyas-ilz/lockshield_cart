/** Cuts empty white borders off product photos, so products fill their card. Safe to run again. */
import sharp from "sharp";
import { client } from "@/server/db";
import { products } from "@/server/repos/catalog";
import { getObject, putObject, WIDTHS } from "@/server/media";
const rows = await products().find({ "images.0": { $exists: true } }, { projection: { images: 1 } }).toArray(), keys = [...new Set(rows.flatMap((r) => r.images.map((i) => i.key)))], size = new Map<string, { w: number; h: number }>(); let done = 0, cut = 0;
const queue = [...keys], work = async () => { for (let k = queue.pop(); k; k = queue.pop()) {
  try { const b = await getObject(`${k}-1200.webp`); if (!b) continue; const m = await sharp(b).metadata(), t = await sharp(b).flatten({ background: "#fff" }).trim({ background: "#ffffff", threshold: 14 }).toBuffer({ resolveWithObject: true }), pad = Math.round(Math.max(t.info.width, t.info.height) * 0.03);
    if (t.info.width < 40 || t.info.height < 40 || (t.info.width + 2 * pad) * (t.info.height + 2 * pad) > 0.92 * m.width! * m.height!) continue;
    const s = await sharp(t.data).extend({ top: pad, bottom: pad, left: pad, right: pad, background: "#ffffff" }).png().toBuffer(); let w = 0, h = 0;
    for (const width of WIDTHS) { const o = await sharp(s).resize({ width, height: width, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true }); await putObject(`${k}-${width}.webp`, o.data, "image/webp"); w = o.info.width; h = o.info.height; } size.set(k, { w, h }); cut++;
  } catch (e) { console.log("skip", k, (e as Error).message); } finally { done++; } } };
await Promise.all(Array.from({ length: 8 }, work));
const ops = rows.filter((r) => r.images.some((i) => size.has(i.key))).map((r) => ({ updateOne: { filter: { _id: r._id }, update: { $set: { images: r.images.map((i) => ({ ...i, ...size.get(i.key) })) } } } }));
if (ops.length) await products().bulkWrite(ops); console.log({ pictures: keys.length, done, cut }); await client.close();
