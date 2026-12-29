import { has } from "@/core/access";
import { listProducts, products } from "@/server/repos/catalog";
import { listCustomers } from "@/server/repos/crm";
import { routeStaff } from "@/server/staff";
/** Quick lookups for forms: products by name or part number, customers by name or phone. */
export async function GET(req: Request) {
  const s = await routeStaff(); if (!s) return Response.json([], { status: 401 }); const p = new URL(req.url).searchParams, q = (p.get("q") ?? "").trim().slice(0, 80); if (q.length < 2) return Response.json([]);
  if (p.get("kind") === "customer") { if (!has(s.roles, ["hr", "sales", "orders", "accounts"])) return Response.json([], { status: 403 }); return Response.json((await listCustomers(q, s, 1)).items.slice(0, 8).map((c) => ({ id: String(c._id), name: c.company || c.name, sub: c.phone }))); }
  const l = (await listProducts({ q, page: 1 })).items.slice(0, 8), sku = await products().find({ _id: { $in: l.map((x) => x._id) } }, { projection: { sku: 1 } }).toArray(); return Response.json(l.map((x) => ({ id: x._id, slug: x.slug, name: x.name, sku: sku.find((y) => y._id === x._id)?.sku ?? null, imageKey: x.image?.key ?? null, unit: x.priceFils === null ? "" : (x.priceFils / 100).toFixed(2), vatBps: x.vatBps, pricesIncludeVat: x.pricesIncludeVat })), /* effective VAT only; cost/margin are never returned here */ { headers: { "Cache-Control": "private, no-store" } });
}
