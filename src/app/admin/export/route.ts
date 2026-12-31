import { has } from "@/core/access";
import { ORDER_STATUS, SOURCES } from "@/core/crm";
import { paidFils, payState } from "@/core/invoice";
import { isoDay } from "@/components/admin/ui";
import { invoices } from "@/server/repos/invoices";
import { orders } from "@/server/repos/orders";
import { customers, leads, listStaff } from "@/server/repos/people";
import { customerWhere } from "@/server/repos/crm";
import { CONSENT, type ConsentState } from "@/core/crm-plus";
import { EMIRATES } from "@/core/crm";
import { col } from "@/server/db";
import type { Settings } from "@/server/types";
import { categories, products } from "@/server/repos/catalog";
import { names } from "@/server/repos/crm";
import { audit, routeStaff } from "@/server/staff";
/** Opens in Excel. A cell that starts like a formula is made plain text, so a customer's text can never run. */
const cell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r\n]/.test(s) && !/^[+-]?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }, m = (f: number) => (f / 100).toFixed(2);
export async function GET(req: Request) {
  const s = await routeStaff(), p = new URL(req.url).searchParams, kind = p.get("kind"); if (!s) return new Response("Sign in first", { status: 401 }); let rows: unknown[][];
  if (kind === "orders" && has(s.roles, ["orders", "accounts"])) { const st = ORDER_STATUS.find((x) => x === p.get("status")), l = await orders().find(st ? { status: st } : {}).sort({ createdAt: -1 }).limit(20000).toArray(); rows = [["Order", "Date", "Status", "Name", "Company", "Phone", "Emirate", "TRN", "Before VAT", "VAT", "Total", "Received"], ...l.map((o) => [o.no, isoDay(o.createdAt), o.status, o.contact.name, o.contact.company, o.contact.phone.slice(1), o.contact.emirate, o.contact.trn, m(o.totals.totalFils - o.totals.vatFils), m(o.totals.vatFils), m(o.totals.totalFils), m(paidFils(o.payments))])]; }
  else if (kind === "invoices" && has(s.roles, ["accounts"])) { const l = await invoices().find({}).sort({ createdAt: -1 }).limit(20000).toArray(); rows = [["Number", "Our draft", "Type", "Status", "Invoice date", "Supply date", "Due", "Customer", "TRN", "Before VAT", "VAT", "Total", "Received"], ...l.map((v) => [v.officialNo ?? "", v.no, v.creditOf ? `Credit note for ${v.creditOf}` : "Invoice", payState(v), isoDay(v.invoiceDate), isoDay(v.supplyDate), isoDay(v.dueAt), v.buyer.name, v.buyer.trn, ...[v.netFils, v.vatFils, v.totalFils].map((x) => m(v.creditOf ? -x : x)), m(paidFils(v.payments))])]; }
  else if (kind === "leads" && has(s.roles, ["hr"])) { const [l, who] = await Promise.all([leads().find({}, { projection: { createdAt: 1, name: 1, company: 1, phone: 1, source: 1, summary: 1, stage: 1, ownerId: 1, firstReplyMin: 1, lostReason: 1 } }).sort({ createdAt: -1 }).limit(20000).toArray(), names()]); rows = [["Date", "Name", "Company", "Phone", "From", "Needs", "Stage", "Owner", "First reply, minutes", "Lost because"], ...l.map((x) => [isoDay(x.createdAt), x.name, x.company, x.phone.slice(1), SOURCES[x.source], x.summary, x.stage, x.ownerId ? who[x.ownerId] : "", x.firstReplyMin ?? "", x.lostReason ?? ""])]; }
  else if (kind === "products" && has(s.roles, ["catalogue"])) { const l = await products().find({}, { projection: { name: 1, sku: 1, brand: 1, priceFils: 1, wasFils: 1, inStock: 1, hidden: 1, slug: 1 } }).sort({ sort: 1, _id: 1 }).toArray(); rows = [["ID", "Part number", "Name", "Brand", "Price", "Old price", "In stock", "On website", "Address"], ...l.map((x) => [x._id, x.sku ?? "", x.name, x.brand ?? "", x.priceFils === null ? "" : m(x.priceFils), x.wasFils === null ? "" : m(x.wasFils), x.inStock ? "yes" : "no", x.hidden ? "no" : "yes", `/product/${x.slug}/`])]; }
  else if (kind === "refill" && has(s.roles, ["catalogue"])) { /* Low/out tracked items for reordering. Cost is staff-only and this export is catalogue-role only. Columns id+qty match the stock CSV import, so the filled sheet can be imported back. */
    const l = await products().find({ trackStock: true, $or: [{ stockQty: { $lte: 0 } }, { stockQty: { $gt: 0 }, $expr: { $lte: ["$stockQty", { $ifNull: ["$lowStockAt", 5] }] } }] }, { projection: { name: 1, sku: 1, brand: 1, categoryIds: 1, stockQty: 1, lowStockAt: 1, costFils: 1, priceFils: 1 } }).sort({ stockQty: 1, name: 1 }).toArray();
    const cats = await categories().find({ _id: { $in: [...new Set(l.flatMap((x) => x.categoryIds ?? []))] } }, { projection: { name: 1, path: 1 } }).toArray(), byId = new Map(cats.map((c) => [c._id, c]));
    rows = [["ID", "Part number", "Name", "Brand", "Category", "Qty", "Alert at", "State", "Cost (AED)", "Selling price (AED)"], ...l.map((x) => [x._id, x.sku ?? "", x.name, x.brand ?? "", (x.categoryIds ?? []).map((id) => byId.get(id)).filter(Boolean).sort((a, b) => b!.path.length - a!.path.length)[0]?.name ?? "", x.stockQty ?? 0, x.lowStockAt ?? 5, (x.stockQty ?? 0) <= 0 ? "Out of stock" : "Low stock", x.costFils == null ? "" : m(x.costFils), x.priceFils === null ? "" : m(x.priceFils)])]; }
  else if (kind === "customers" && has(s.roles, ["hr", "sales", "orders", "accounts"])) {
    /* Same segment filters as the customers list; own-only staff export only their own. Headers match the CSV import, so the file can be edited and imported back. */
    const consent = CONSENT.find((c) => c === p.get("consent")) as ConsentState | undefined, emirate = EMIRATES.find((e) => e === p.get("emirate"));
    const w = customerWhere({ q: p.get("q")?.trim() || undefined, tag: p.get("tag")?.trim() || undefined, emirate, owner: s.own ? undefined : p.get("owner") || undefined, consent, company: p.get("company")?.trim() || undefined }, s);
    const [l, staff, set] = await Promise.all([customers().find(w as any, { projection: { name: 1, phone: 1, company: 1, email: 1, emirate: 1, address: 1, tags: 1, consent: 1, ownerId: 1, customFields: 1 } }).sort({ lastContactAt: -1 }).limit(20000).toArray(), listStaff(true), col<Settings>("settings").findOne({ _id: "site" })]);
    const byId = new Map(staff.map((x) => [x.id, x])), defs = set?.contactFields ?? [];
    const defKeys = new Set(defs.map((d) => d.key)), extraKeys = [...new Set(l.flatMap((c) => Object.keys(c.customFields ?? {})))].filter((k) => !defKeys.has(k)).slice(0, 20);
    const keys = [...defs.map((d) => d.key), ...extraKeys];
    rows = [["name", "phone", "company", "email", "emirate", "address", "tags", "consent", "consent_source", "consent_at", "owner", "owner_email", ...keys],
      ...l.map((c) => [c.name, c.phone.slice(1), c.company, c.email, c.emirate, c.address, (c.tags ?? []).join(";"), c.consent?.whatsapp ?? "unknown", c.consent?.source ?? "", c.consent?.at ? isoDay(c.consent.at) : "", c.ownerId ? byId.get(c.ownerId)?.name ?? "" : "", c.ownerId ? byId.get(c.ownerId)?.email ?? "" : "", ...keys.map((k) => (c.customFields ?? {})[k] ?? "")])];
  }
  else return new Response("Not allowed", { status: 403 });
  await audit(s, `Exported ${kind}`, `${rows.length - 1} rows`); return new Response("\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}-${isoDay(new Date())}.csv"`, "Cache-Control": "no-store" } });
}
