import { MongoClient, type Db, type ClientSession } from "mongodb";
import { env } from "@/env";

const store = globalThis as unknown as { __mongo?: MongoClient };
export const client = (store.__mongo ??= new MongoClient(env.MONGODB_URI, { maxPoolSize: 10, ignoreUndefined: true }));
export const db: Db = client.db(env.MONGODB_DB);
export const col = <T extends object>(name: string) => db.collection<T>(name);

/** Runs work in one transaction; every change is kept or none is. */
export const inTransaction = <T>(work: (s: ClientSession) => Promise<T>) => client.withSession((s) => s.withTransaction(() => work(s)));

/** Next number in a named sequence, for example LSC-2026-00001. */
export async function nextNumber(prefix: string, width: number, session?: ClientSession, now = new Date()) {
  const id = `${prefix}-${now.getUTCFullYear()}`;
  const r = await col<{ _id: string; n: number }>("counters").findOneAndUpdate({ _id: id }, { $inc: { n: 1 } }, { upsert: true, returnDocument: "after", session });
  return `${id}-${String(r!.n).padStart(width, "0")}`;
}
