/** Checks the MongoDB settings: connect, sign in, write and delete one test record, transactions, what is stored. Never prints the address or password.
 *  Run: npx tsx --env-file=.env scripts/verify/mongo.mts */
import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import { databaseName } from "../../src/core/connections";
const e = process.env, say = (ok: boolean | null, t: string) => console.log(ok === null ? "note" : ok ? "ok  " : "FAIL", t), uri = e.MONGODB_URI ?? "", name = databaseName(uri, e.MONGODB_DB);
say(!!uri, `MONGODB_URI ${uri ? "is set" : "is missing"}`); say(null, e.MONGODB_DB ? "MONGODB_DB is set" : `MONGODB_DB is not set, so the site uses the name "${name}"`);
for (const n of ["ADMIN_USERNAME", "ADMIN_PASSWORD"]) { const v = e[n] ?? e[n.toLowerCase()]; say(!!v, `${n.toLowerCase()} ${v ? "is set" : "is missing"}`); }
{ const u = e.ADMIN_USERNAME ?? e.admin_username ?? "", p = e.ADMIN_PASSWORD ?? e.admin_password ?? ""; if (u) say(null, u.includes("@") ? "the username is an email address" : "the username is a plain name, not an email address"); if (p) say(p.length >= 10, "the password has at least 10 characters"); }
say((e.BETTER_AUTH_SECRET ?? "").length >= 32, "BETTER_AUTH_SECRET is long enough"); say(null, `SITE_URL ${e.SITE_URL ? "is set" : "is not set, so the site uses http://localhost:3100"}`);
if (!uri) process.exit(1);
const hide = (s: string) => s.split(uri).join("[hidden]").replace(/mongodb(\+srv)?:\/\/\S+/g, "[hidden]").replace(/[\w.-]+\.mongodb\.net(:\d+)?/g, "[server]").slice(0, 200), c = new MongoClient(uri, { serverSelectionTimeoutMS: 12000 });
const step = async (t: string, f: () => Promise<unknown>) => { const at = Date.now(); try { const r = await f(); say(r !== false, `${t}${typeof r === "string" ? `: ${r}` : ""} (${Date.now() - at} ms)`); return true; } catch (x) { say(false, `${t}: ${(x as Error).name} ${hide((x as Error).message)}`); return false; } };
if (await step("connects and signs in", () => c.db(name).command({ ping: 1 }).then(() => true))) {
  const db = c.db(name), test = `connection_check_${randomBytes(4).toString("hex")}`;
  await step("answers a second time", () => db.command({ ping: 1 }).then(() => true));
  await step("what is stored", async () => { const all = (await db.listCollections({}, { nameOnly: true }).toArray()).map((x) => x.name).sort(), out: string[] = []; for (const n of all) out.push(`${n} ${await db.collection(n).estimatedDocumentCount()}`); return out.join(", ") || "nothing yet"; });
  await step("has an admin who can sign in", async () => (await db.collection("user").countDocuments({ roles: "admin", active: true })) > 0);
  await step("saves, reads and deletes a test record", async () => { const t = db.collection(test); try { await t.insertOne({ a: 1 }); const r = await t.findOne({ a: 1 }); return !!r && (await t.deleteOne({ a: 1 })).deletedCount === 1; } finally { await t.drop().catch(() => {}); } });
  await step("supports all-or-nothing saves (orders need this)", async () => { const t = db.collection(test); await db.createCollection(test); try { await c.withSession((s) => s.withTransaction(async () => { await t.insertOne({ b: 1 }, { session: s }); })); return (await t.countDocuments({ b: 1 })) === 1; } finally { await t.drop().catch(() => {}); } });
  await step("test collection is gone again", async () => !(await db.listCollections({ name: test }).toArray()).length); }
await c.close();
