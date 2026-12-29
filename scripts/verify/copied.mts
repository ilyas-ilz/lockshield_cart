/** After copy-to-live: compares the live shop with the prepared one, and opens photos from R2. Reads only; prints counts, never a key.
 *  npx tsx --env-file-if-exists=.env scripts/verify/copied.mts */
import { MongoClient } from "mongodb"; import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3"; import { readdirSync } from "node:fs";
import { env } from "@/env"; import { client, db } from "@/server/db"; let bad = 0; const ok = (n: string, x: unknown) => { if (!x) bad++; console.log(x ? "ok  " : "FAIL", n); };
const from = new MongoClient("mongodb://127.0.0.1:27117/?replicaSet=lockshield"), src = from.db("lockshield"); ok(`the shop is in "${env.MONGODB_DB}"`, env.MONGODB_DB === "lockshield_shop");
await Promise.all(["categories", "brands", "tags", "products", "articles", "pages", "redirects", "settings"].map(async (n) => { const [a, b] = await Promise.all([src.collection(n).countDocuments(), db.collection(n).countDocuments()]); ok(`${n}: ${b} of ${a}`, a === b); }));
const pick = await src.collection<any>("products").aggregate([{ $sample: { size: 40 } }]).toArray(), got = await db.collection<any>("products").find({ _id: { $in: pick.map((p) => p._id) } }).toArray(); ok("40 random products are the same", pick.every((p) => JSON.stringify(got.find((g) => g._id === p._id)) === JSON.stringify(p)));
for (const n of ["orders", "customers", "leads"]) ok(`no test ${n} were copied`, !(await db.collection(n).countDocuments()));
if (env.R2_BUCKET) { const s3 = new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY! } }), have = new Map<string, number>(); let t: string | undefined; const pre = `${env.R2_FOLDER ? env.R2_FOLDER.replace(/\/$/, "") + "/" : ""}public/img/`;
  do { const r = await s3.send(new ListObjectsV2Command({ Bucket: env.R2_BUCKET, Prefix: pre, ContinuationToken: t })); for (const o of r.Contents ?? []) have.set(o.Key!.slice(pre.length), o.Size ?? 0); t = r.NextContinuationToken; } while (t);
  const files = readdirSync(".data/media/public/img"), miss = files.filter((f) => !have.get(f)); ok(`photos: ${files.length - miss.length} of ${files.length}`, !miss.length); if (miss.length) console.log("  missing", miss.slice(0, 5)); }
await from.close(); await client.close(); console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
