import { categories, products } from "@/server/repos/catalog";
import type { Image } from "@/server/types";
import { failed, fetchImage, pool } from "./images";
import { raw } from "./raw";
export async function importProductImages() {
  const todo = await products().find({ images: { $size: 0 }, "sourceImages.0": { $exists: true }, edited: { $ne: "images" } }, { projection: { sourceImages: 1 } }).toArray(); let n = 0;
  await pool(todo, 8, async (p) => {
    const images = (await Promise.all(p.sourceImages.map((s) => fetchImage(s.src, s.alt)))).filter((x): x is Image => !!x);
    if (images.length) await products().updateOne({ _id: p._id }, { $set: { images } });
    if (++n % 200 === 0) console.log(`${n} of ${todo.length} products`);
  });
  await pool(raw<any[]>("categories").filter((c) => c.image?.src), 4, async (c) => { const i = await fetchImage(c.image.src, c.name); if (i) await categories().updateOne({ _id: c.id, imageKey: null }, { $set: { imageKey: i.key } }); });
  return { products: n, failed: failed.length, sample: failed.slice(0, 5) };
}
