/** Local computer only. Makes one test account per role plus sample customers, orders and chats. `--clean` removes all of it again. */
import { writeFileSync } from "node:fs";
import { ObjectId } from "mongodb";
import { env } from "@/env";
import { ROLES } from "@/core/crm";
import { createStaff } from "@/server/auth";
import { client, col, db } from "@/server/db";
import { ensureIndexes } from "@/server/indexes";
import { invoiceFromOrder } from "@/server/repos/invoices";
import { assignLead, createLead, markReplied } from "@/server/repos/leads";
import { moveOrder, orders, placeOrder } from "@/server/repos/orders";
import { products } from "@/server/repos/catalog";
import { createQuote, QUOTE_TERMS, setQuote } from "@/server/repos/quotes";
import { createTask } from "@/server/repos/tasks";
import { leads } from "@/server/repos/people";
import { ingest } from "@/server/whatsapp/ingest";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.MONGODB_URI)) throw new Error("This script only runs on a local database");
for (const c of ["user", "account", "session", "verification", "customers", "leads", "orders", "quotes", "invoices", "tasks", "activities", "conversations", "messages", "notices", "carts", "counters", "auditLog", "rateLimit", "rateLimits", "searches", "clicks"]) await db.collection(c).deleteMany({});
if (process.argv.includes("--clean")) { console.log("Test data removed"); await client.close(); process.exit(0); }
await ensureIndexes();
const NAMES = { admin: "Test Admin", hr: "Test HR", sales: "Test Sales One", orders: "Test Orders", accounts: "Test Accounts", catalogue: "Test Catalogue" }, out: Record<string, { id: string; email: string; password: string }> = {};
for (const r of ROLES) { const email = `${r}@staff.test`, x = await createStaff({ name: NAMES[r], email, roles: [r], mustChange: false }); out[r] = { id: x.id, email, password: x.password }; }
{ const x = await createStaff({ name: "Test Sales Two", email: "sales2@staff.test", roles: ["sales"], mustChange: false }); out.sales2 = { id: x.id, email: "sales2@staff.test", password: x.password }; }
writeFileSync(".data/staff.json", JSON.stringify(out, null, 1));
const S = (r: string) => ({ id: out[r]!.id, name: r === "sales2" ? "Test Sales Two" : NAMES[r as keyof typeof NAMES] }), hour = 3600_000, now = Date.now();
const people = ["Mariam Contracting", "Gulf Tower FM", "Sana Al Ali", "Falcon Fit-out", "Omar Said", "Blue Bay Hotel", "Priya Nair", "Desert Rose Cafe", "Yusuf Khan", "Al Noor School", "Lina Haddad", "Marina Warehouse"], wants = ["Annual maintenance for 3 floors", "20 smoke detectors", "Extinguisher refilling", "Fire alarm panel price", "Emergency lights for a villa"];
const { SOURCES } = await import("@/core/crm"), sources = Object.keys(SOURCES) as any[];
for (let i = 0; i < people.length; i++) {
  const at = new Date(now - [0.4, 3, 26, 50, 75, 100, 122, 170, 200, 260, 320, 380][i]! * hour), { leadId } = await createLead({ contact: { name: people[i]!, phone: `+9715000001${String(i).padStart(2, "0")}`, company: i % 3 ? "" : people[i]! + " LLC", emirate: "Dubai" }, source: sources[i % sources.length], summary: wants[i % wants.length]!, message: "Please send the price with delivery.", attribution: { page: i % 2 ? "/services/" : "/request-a-quote/", ...(i % 3 && { referrer: "https://www.google.com/" }) }, at });
  if (i > 2) { const who = i % 2 ? "sales" : "sales2"; await assignLead(leadId, out[who]!.id, "Test HR", null); if (i > 4) await markReplied(new ObjectId(leadId), S(who).name, "WhatsApp"); if (i > 6) await leads().updateOne({ _id: new ObjectId(leadId) }, { $set: { stage: (["Quoted", "Won", "Lost", "Won", "Contacted"] as const)[i - 7]!, firstReplyMin: 12 * i, ...(i === 9 && { lostReason: "Price too high" }), ...(i === 11 && { followUpAt: new Date(now - hour) }) } }); }
}
const goods = await products().find({ hidden: false, priceFils: { $gt: 5000 }, "images.0": { $exists: true } }).sort({ sort: 1 }).limit(6).toArray(), ask = await products().findOne({ hidden: false, priceFils: null });
for (let i = 0; i < 5; i++) { const items = i === 3 && ask ? [{ id: ask._id, qty: 2 }] : goods.slice(i, i + 2).map((p) => ({ id: p._id, qty: i + 1 })), contact = { name: people[i]!, phone: `+9715000001${String(i).padStart(2, "0")}`, email: "", company: "", trn: "", emirate: "Dubai", address: "Test street 1", notes: i ? "" : "Please deliver in the morning" }; let r = await placeOrder({ key: `demo-${i}`, items, contact, seenFils: 0 }); if ("changed" in r) r = await placeOrder({ key: `demo-${i}`, items, contact, seenFils: r.totalFils }); if ("order" in r && i > 2 && i !== 3) await moveOrder(String(r.order._id), r.order.version, "Confirmed", S("orders")); }
const o = (await orders().find({}).sort({ _id: -1 }).toArray()), lead = (await leads().findOne({ stage: "Quoted" }))!;
const q = await createQuote({ customerId: lead.customerId, leadId: lead._id, lines: goods.slice(0, 3).map((p) => ({ productId: p._id, slug: p.slug, name: p.name, sku: p.sku, imageKey: p.images[0]!.key, qty: 4, unitFils: p.priceFils })), days: 14, terms: QUOTE_TERMS, staff: S("sales") }); await setQuote(String(q._id), "Sent", "Test Sales One");
await invoiceFromOrder(String(o[0]!._id), "Test Accounts");
await createTask({ title: "Call the hotel about the site visit", assigneeId: out.sales!.id, dueAt: new Date(now - hour), link: { type: "lead", id: String(lead._id), label: lead.name } as any }, S("hr"));
await createTask({ title: "Add photos for the new alarm panels", assigneeId: out.catalogue!.id, dueAt: new Date(now + 26 * hour), link: null }, S("admin"));
await createTask({ title: "Check last month's unpaid invoices", assigneeId: out.accounts!.id, dueAt: null, link: null }, S("admin"));
await ingest({ entry: [{ changes: [{ value: { contacts: [{ wa_id: "971500000105", profile: { name: "Blue Bay Hotel" } }], messages: [{ id: "wamid.demo1", from: "971500000105", timestamp: String(Math.floor(now / 1000) - 2400), type: "text", text: { body: "Hello, is the panel in stock? We need two by Thursday." } }] } }] }] });
await col<any>("carts").insertOne({ _id: "demo-cart", items: [{ id: goods[0]!._id, qty: 3 }], phone: "+971500000120", name: "Test Visitor", createdAt: new Date(now - 5 * hour), updatedAt: new Date(now - 4 * hour), contacted: null });
console.log("Ready. Sign-in details are in .data/staff.json"); await client.close();
