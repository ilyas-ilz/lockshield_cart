import { planRedirect, RESERVED } from "@/core/redirects";
import { col } from "../db";
import type { Article } from "../types";
export type Redirect = { _id: string; to: string; status: number; by: string; at: Date };
export const redirects = () => col<Redirect>("redirects"), articles = () => col<Article>("articles");
export async function addRedirect(from: string, to: string, by: string) {
  const map = new Map((await redirects().find({}, { projection: { to: 1 } }).toArray()).map((r) => [r._id, r.to])), plan = planRedirect(from, to, map), at = new Date();
  await redirects().bulkWrite([...plan].map(([k, v]) => ({ updateOne: { filter: { _id: k }, update: { $set: { to: v, status: 301, by, at } }, upsert: true } }))); return plan.size;
}
/** When an address becomes live again, an old redirect on it would hide the page. */
export const freeAddress = (path: string) => redirects().deleteOne({ _id: path });
export async function addressTaken(slug: string, self?: string) { if (slug === self) return false; if (RESERVED.has(slug.split("/")[0]!)) return true; return !!(await col<{ _id: string }>("pages").findOne({ _id: slug }, { projection: { _id: 1 } })) || !!(await articles().findOne({ _id: slug }, { projection: { _id: 1 } })); }
