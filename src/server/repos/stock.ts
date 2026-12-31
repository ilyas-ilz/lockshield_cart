import { ObjectId, type ClientSession } from "mongodb";
import { heldBy, isTracked, lineDiff, lineQuantities, movementKey, nextCycle } from "@/core/stock";
import type { Line } from "../crm-types";
import { col } from "../db";
import { products } from "./catalog";
/** One row per stock change. Order movements carry deterministic keys
    (reserve/release:<order>:<product>:<cycle>) so retries can never double-count. */
export type StockMovement = { _id: string; productId: number; delta: number; qtyAfter: number; kind: "reserve" | "release" | "edit" | "manual" | "import"; orderId: string | null; reason: string; by: string; at: Date };
export const movements = () => col<StockMovement>("stockMovements");
const history = async (orderId: string, s: ClientSession) => { const rows = await movements().find({ orderId }, { projection: { productId: 1, delta: 1 }, session: s }).toArray(); return { keys: rows.map((m) => m._id), held: heldBy(rows) }; };
/** Atomically take qty from a tracked product. Untracked products are left alone.
    Throws a customer-safe message when there is not enough. Returns qty after, or null if untracked. */
async function take(productId: number, qty: number, s: ClientSession): Promise<number | null> {
  const p = await products().findOne({ _id: productId }, { projection: { name: 1, trackStock: 1, stockQty: 1, inStock: 1, showStockQty: 1 }, session: s });
  if (!p || !isTracked(p)) return null;
  const r = await products().findOneAndUpdate(
    { _id: productId, trackStock: true, stockQty: { $gte: qty } },
    [{ $set: { stockQty: { $subtract: ["$stockQty", qty] }, inStock: { $gt: [{ $subtract: ["$stockQty", qty] }, 0] }, updatedAt: new Date() } }],
    { returnDocument: "after", session: s },
  );
  if (!r) throw new Error(p.showStockQty ? `Only ${Math.max(0, p.stockQty ?? 0)} available of ${p.name}. Please reduce the quantity.` : `Not enough stock of ${p.name}. Please reduce the quantity or ask us on WhatsApp.`);
  return r.stockQty ?? null;
}
async function giveBack(productId: number, qty: number, s: ClientSession): Promise<number | null> {
  const r = await products().findOneAndUpdate(
    { _id: productId, trackStock: true },
    [{ $set: { stockQty: { $add: [{ $ifNull: ["$stockQty", 0] }, qty] }, inStock: true, updatedAt: new Date() } }],
    { returnDocument: "after", session: s },
  );
  return r ? r.stockQty ?? null : null;
}
/** Takes whatever the order needs and does not hold yet. Safe to call again: the second call finds nothing missing. */
export async function reserveForOrder(orderId: ObjectId, lines: Line[], by: string, s: ClientSession) {
  const id = orderId.toString(), { keys, held } = await history(id, s);
  for (const [productId, qty] of lineQuantities(lines)) {
    const need = qty - (held.get(productId) ?? 0); if (need <= 0) continue;
    const after = await take(productId, need, s);
    if (after === null) continue;
    await movements().insertOne({ _id: movementKey("reserve", id, productId, nextCycle(keys, "reserve", id, productId)), productId, delta: -need, qtyAfter: after, kind: "reserve", orderId: id, reason: "Order placed", by, at: new Date() }, { session: s });
  }
}
/** Puts back everything a cancelled order still holds, including products added to it later. Safe to call again: the second call does nothing. */
export async function releaseForOrder(orderId: ObjectId, by: string, s: ClientSession) {
  const id = orderId.toString(), { keys, held } = await history(id, s);
  for (const [productId, qty] of held) {
    if (qty <= 0) continue;
    const after = await giveBack(productId, qty, s);
    if (after === null) continue;
    await movements().insertOne({ _id: movementKey("release", id, productId, nextCycle(keys, "release", id, productId)), productId, delta: qty, qtyAfter: after, kind: "release", orderId: id, reason: "Order cancelled", by, at: new Date() }, { session: s });
  }
}
/** Order lines edited before confirmation: take/restock only the difference, and never give back more than the order took. */
export async function adjustForOrderEdit(orderId: ObjectId, version: number, oldLines: Line[], newLines: Line[], by: string, s: ClientSession) {
  const id = orderId.toString(), { held } = await history(id, s);
  for (const [productId, change] of lineDiff(oldLines, newLines)) {
    const diff = change > 0 ? change : -Math.min(-change, Math.max(0, held.get(productId) ?? 0)); if (!diff) continue;
    const after = diff > 0 ? await take(productId, diff, s) : await giveBack(productId, -diff, s);
    if (after === null) continue;
    await movements().insertOne({ _id: `edit:${id}:${productId}:${version}`, productId, delta: -diff, qtyAfter: after, kind: "edit", orderId: id, reason: "Order lines edited", by, at: new Date() }, { session: s });
  }
}
/** Manual refill/correction from the stock sheet or CSV import. Sets the exact quantity,
    turns tracking on, keeps inStock in sync and records who/why. `seen` is the number staff
    had on screen: when an order moved it since, nothing is saved and null comes back. */
export async function setStockQty(productId: number, qty: number, reason: string, by: string, kind: "manual" | "import" = "manual", s?: ClientSession, seen?: number | null): Promise<string | null> {
  const before = await products().findOne({ _id: productId }, { projection: { name: 1, stockQty: 1 }, session: s });
  if (!before) throw new Error("Product not found");
  if (seen !== undefined && (before.stockQty ?? null) !== seen) return null;
  const saved = await products().updateOne({ _id: productId, stockQty: before.stockQty ?? null } as any, { $set: { trackStock: true, stockQty: qty, inStock: qty > 0, updatedAt: new Date() }, $inc: { version: 1 } }, { session: s }); if (!saved.matchedCount) return null;
  await movements().insertOne({ _id: new ObjectId().toString(), productId, delta: qty - (before.stockQty ?? 0), qtyAfter: qty, kind, orderId: null, reason: reason.slice(0, 200) || "Stock sheet", by, at: new Date() }, { session: s });
  return before.name;
}
