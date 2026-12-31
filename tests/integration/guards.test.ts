import { beforeAll, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.MONGODB_DB = "t_guards"; });
import { col, db } from "@/server/db"; import { ensureIndexes } from "@/server/indexes"; import { products } from "@/server/repos/catalog";
import { editOrder, moveOrder, orders, placeOrder } from "@/server/repos/orders"; import { invoiceFromOrder } from "@/server/repos/invoices";
import { saveProduct } from "@/server/repos/products-admin"; import { movements, setStockQty } from "@/server/repos/stock"; import { checkWebhookUrl, privateIp } from "@/server/repos/automations";
const by = { id: "o", name: "Joseph" }, contact = { name: "Yousef", phone: "+971500000148", email: "", company: "", trn: "", emirate: "Dubai", address: "", notes: "" };
const p = (id: number) => ({ _id: id, slug: "p" + id, name: "Product " + id, sku: null, brand: null, priceFils: 1000, wasFils: null, hidden: false, trackStock: true, stockQty: 10, inStock: true, images: [], terms: [], edited: [], categoryIds: [], seo: { title: "", description: "" }, sort: id, version: 1 });
const left = async (id: number) => (await products().findOne({ _id: id }))!.stockQty;
let n = 0; async function order(items: { id: number; qty: number }[]) { const r = await placeOrder({ key: "g" + ++n, items, contact, seenFils: items.reduce((s, i) => s + i.qty * 1000, 0) }); if (!("order" in r)) throw new Error("changed " + r.totalFils); return r.order; }
beforeAll(async () => { await db.dropDatabase(); await ensureIndexes(); await products().insertMany([1, 2, 3, 4, 5, 6].map(p) as any); await col<any>("categories").insertOne({ _id: 9, name: "Alarms", path: "alarms", parentId: 0, count: 0 }); await col<any>("settings").insertOne({ _id: "site", vatBps: 0, pricesIncludeVat: false, freeDeliveryFromFils: 0, deliveryFils: null, autoShare: false }); });
describe("stock always adds up", () => {
  it("gives back exactly what an edited order holds", async () => {
    const o = await order([{ id: 1, qty: 2 }]), id = String(o._id); expect(await left(1)).toBe(8);
    const e = await editOrder(id, 1, { lines: [{ ...o.lines[0]!, qty: 5 }, { ...o.lines[0]!, productId: 2, slug: "p2", name: "Product 2", qty: 3 }] }, by); expect([await left(1), await left(2)]).toEqual([5, 7]);
    await moveOrder(id, e.version, "Cancelled", by); expect([await left(1), await left(2)]).toEqual([10, 10]);
  });
  it("takes and returns once, however often it is cancelled", async () => { const o = await order([{ id: 3, qty: 4 }]), id = String(o._id); await Promise.allSettled([1, 2, 3].map(() => moveOrder(id, 1, "Cancelled", by))); expect(await left(3)).toBe(10); });
  it("refuses more than there is", async () => { await expect(order([{ id: 3, qty: 11 }])).rejects.toThrow(/stock|available/i); expect(await left(3)).toBe(10); });
});
describe("saving never undoes an order", () => {
  const form = (o: object = {}) => ({ name: "Product 4", slug: "p4", sku: null, brand: null, priceFils: 1000, wasFils: null, inStock: true, hidden: false, summaryHtml: "", descriptionHtml: "", categoryIds: [9], images: [], seo: { title: "", description: "" }, trackStock: true, stockQty: 10, lowStockAt: null, showStockQty: null, ...o }) as any;
  it("keeps the live quantity when only the name was changed", async () => { await order([{ id: 4, qty: 3 }]); const v = (await products().findOne({ _id: 4 }))!.version; await saveProduct(4, v, form({ name: "Renamed" }), "Mona", 10); expect(await products().findOne({ _id: 4 })).toMatchObject({ name: "Renamed", stockQty: 7 }); });
  it("asks again when both changed it", async () => { const v = (await products().findOne({ _id: 4 }))!.version; await expect(saveProduct(4, v, form({ stockQty: 50 }), "Mona", 10)).rejects.toThrow("Orders changed the stock"); await saveProduct(4, v, form({ stockQty: 50 }), "Mona", 7); expect(await left(4)).toBe(50); expect(await movements().findOne({ productId: 4, reason: "Product page" })).toMatchObject({ delta: 43, qtyAfter: 50 }); });
  it("leaves a sheet row alone when an order moved it", async () => { expect(await setStockQty(5, 20, "Count", "Mona", "manual", undefined, 9)).toBeNull(); expect(await left(5)).toBe(10); expect(await setStockQty(5, 20, "Count", "Mona", "manual", undefined, 10)).toBe("Product 5"); expect(await left(5)).toBe(20); });
});
describe("money", () => { it("makes no invoice before the order is confirmed", async () => { const o = await order([{ id: 6, qty: 1 }]); await expect(invoiceFromOrder(String(o._id), "Priya")).rejects.toThrow("Confirm the order first"); await moveOrder(String(o._id), 1, "Confirmed", by); expect((await invoiceFromOrder(String(o._id), "Priya")).status).toBe("Draft"); expect(await orders().countDocuments({ _id: o._id, status: "Confirmed" })).toBe(1); }); });
describe("webhooks cannot reach inside", () => {
  it("knows every private address", () => { for (const ip of ["127.0.0.1", "10.0.0.1", "172.16.5.4", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fd00::1", "fe80::1", "nonsense"]) expect(privateIp(ip), ip).toBe(true); for (const ip of ["8.8.8.8", "2606:4700:4700::1111"]) expect(privateIp(ip), ip).toBe(false); });
  it("refuses bad addresses", async () => { for (const u of ["http://example.com/", "https://localhost/", "https://127.0.0.1/", "https://[::1]/", "https://user:pw@example.com/", "https://example.com:8443/", "file:///etc/passwd", "https://169.254.169.254/latest/"]) await expect(checkWebhookUrl(u), u).rejects.toThrow(); });
});
