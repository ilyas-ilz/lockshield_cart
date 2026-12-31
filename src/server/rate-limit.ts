import { headers } from "next/headers";
import { counter, visitorKey } from "@/core/visitor";
import { col } from "./db";
/** The hosting sets x-real-ip itself, so a visitor cannot choose it. */
export async function visitor() { const h = await headers(); return visitorKey(h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "local"); }
/** Counts tries per visitor in a time window. Returns false once the limit is passed. */
export async function allow(name: string, limit: number, minutes: number, who?: string) {
  const key = who ?? (await visitor()), w = Math.floor(Date.now() / (minutes * 60_000));
  const r = await col<{ _id: string; n: number; until: Date }>("rateLimits").findOneAndUpdate({ _id: `${name}:${key}:${w}` }, { $inc: { n: 1 }, $setOnInsert: { until: new Date((w + 2) * minutes * 60_000) } }, { upsert: true, returnDocument: "after" });
  return (r?.n ?? 1) <= limit;
}
const SOFT = { suggest: counter(300, 60_000), price: counter(300, 60_000), search: counter(30, 10 * 60_000), click: counter(25, 10 * 60_000), media: counter(120, 60_000) };
/** For cheap things a robot could repeat thousands of times. Nothing is written to the database. */
export const calm = async (what: keyof typeof SOFT) => SOFT[what](await visitor());
const STAFF = counter(240, 60_000);
/** One signed-in person, all admin actions and lists together. Far above what anyone clicks, low enough to stop a stolen session or a runaway script. */
export const staffCalm = (id: string) => STAFF(id);
