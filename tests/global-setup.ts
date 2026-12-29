import { MongoMemoryReplSet } from "mongodb-memory-server";
/** One in-memory replica set for the whole run. Each test file uses its own database name. */
export default async function setup() {
  const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "8.3.16" } });
  process.env.MONGODB_URI = rs.getUri();
  return () => rs.stop();
}
