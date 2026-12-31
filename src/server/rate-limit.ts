import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { counter, visitorKey } from "@/core/visitor";
import { col } from "./db";
/** Vercel sets x-real-ip itself; Cloudflare sets cf-connecting-ip. x-forwarded-for
    is only trusted outside production, where a local proxy may be the only source. */
export async function visitor() { const h = await headers(); return visitorKey(h.get("x-real-ip") ?? h.get("cf-connecting-ip") ?? (process.env.NODE_ENV === "production" ? "local" : h.get("x-forwarded-for")?.split(",")[0] ?? "local")); }
export async function userAgent() { return (await headers()).get("user-agent") ?? ""; }
/** Counts tries per visitor in a time window. Returns false once the limit is passed. */
export async function allow(name: string, limit: number, minutes: number, who?: string) {
  const key = who ?? (await visitor()), w = Math.floor(Date.now() / (minutes * 60_000));
  const r = await col<{ _id: string; n: number; until: Date }>("rateLimits").findOneAndUpdate({ _id: `${name}:${key}:${w}` }, { $inc: { n: 1 }, $setOnInsert: { until: new Date((w + 2) * minutes * 60_000) } }, { upsert: true, returnDocument: "after" });
  return (r?.n ?? 1) <= limit;
}
/** Per phone/email bucket. The value is hashed, so rateLimits never stores it raw. */
export const allowIdentity = (name: string, limit: number, minutes: number, value: string) => allow(name, limit, minutes, createHash("sha256").update(value.trim().toLowerCase()).digest("hex").slice(0, 32));
const SOFT = { suggest: counter(300, 60_000), price: counter(300, 60_000), search: counter(30, 10 * 60_000), click: counter(25, 10 * 60_000), media: counter(120, 60_000) };
export const calm = async (what: keyof typeof SOFT) => SOFT[what](await visitor());
const STAFF = counter(240, 60_000);
export const staffCalm = (id: string) => STAFF(id);
