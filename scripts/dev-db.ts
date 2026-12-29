/** Local MongoDB for development. Data stays in .data/mongo between runs. */
import { mkdirSync } from "node:fs";
import { MongoMemoryReplSet } from "mongodb-memory-server";
mkdirSync(".data/mongo", { recursive: true });
const rs = await MongoMemoryReplSet.create({
  replSet: { name: "lockshield", count: 1, storageEngine: "wiredTiger" },
  instanceOpts: [{ port: 27117, dbPath: ".data/mongo", storageEngine: "wiredTiger" }],
  binary: { version: "8.3.16" },
});
console.log("MongoDB ready on port 27117", rs.getUri());
const stop = async () => { await rs.stop({ doCleanup: false }); process.exit(0); };
process.on("SIGINT", stop); process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
