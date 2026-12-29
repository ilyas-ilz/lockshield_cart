import { shelfOrder } from "@/core/shelf";
import { categories, products } from "./catalog";
/** Works out the "Featured" order of the whole shop again. Safe to run at any time. */
export async function mixShelf() {
  const cats = await categories().find({}, { projection: { parentId: 1 } }).toArray(), up = new Map(cats.map((c) => [c._id, c.parentId]));
  const line = (id: number) => { const out = [id]; for (let p = up.get(id); p && !out.includes(p); p = up.get(p)) out.push(p); return out; };
  const rows = await products().find({}, { projection: { categoryIds: 1, brandSlug: 1, priceFils: 1, inStock: 1, images: { $slice: 1 } } }).sort({ sort: 1, _id: 1 }).toArray();
  const ids = shelfOrder(rows.map((p) => { const l = p.categoryIds.filter((c) => up.has(c)).map(line).sort((a, b) => b.length - a.length || a[0]! - b[0]!)[0] ?? [0]; return { id: p._id, group: l[0]!, top: l.at(-1)!, brand: p.brandSlug, ready: p.priceFils === null ? 2 : p.inStock && p.images?.length ? 0 : 1 }; }));
  if (ids.length) await products().bulkWrite(ids.map((_id, i) => ({ updateOne: { filter: { _id }, update: { $set: { sort: i + 1 } } } })), { ordered: false });
  return ids.length;
}
