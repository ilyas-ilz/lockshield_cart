import { ObjectId } from "mongodb";
import { blank, parseSections, SECTIONS, type Section } from "@/core/sections";
import { col, inTransaction } from "../db";
import type { Seo } from "../types";
import { addressTaken, freeAddress } from "./content";
import { Conflict } from "./orders";
export type Body = { sections: Section[]; seo: Seo };
export type Page = { _id: string; title: string; system: boolean; published: (Body & { at: Date; by: string }) | null; draft: (Body & { at: Date; by: string }) | null; version: number; updatedAt: Date };
export type Version = { _id: ObjectId; slug: string; title: string; at: Date; by: string } & Body;
export const KEEP = 20;
export const pages = () => col<Page>("pages"), versions = () => col<Version>("pageVersions");
const clash = () => new Conflict("Someone else changed this page. Reload it to see their version.");
const seoOf = (s: Seo | undefined): Seo => ({ title: String(s?.title ?? "").trim().slice(0, 120), description: String(s?.description ?? "").trim().slice(0, 320) });
/** Saves a private draft. Visitors keep seeing the published page. */
export async function saveDraft(slug: string, version: number, d: { title: string; seo: Seo; sections: unknown }, by: string) {
  const title = d.title.trim().slice(0, 100); if (!title) throw new Error("The page needs a name"); const sections = parseSections(d.sections), now = new Date();
  const r = await pages().findOneAndUpdate({ _id: slug, version }, { $set: { title, draft: { sections, seo: seoOf(d.seo), at: now, by }, updatedAt: now }, $inc: { version: 1 } }, { returnDocument: "after" }); if (!r) throw clash(); return r;
}
export async function publishPage(slug: string, version: number, by: string) {
  return inTransaction(async (s) => {
    const p = await pages().findOne({ _id: slug, version }, { session: s }); if (!p) throw clash(); if (!p.draft) throw new Error("There is nothing new to publish"); if (!p.draft.sections.some((x) => !x.hidden)) throw new Error("Show at least one section before publishing");
    const now = new Date(), row = (b: Body & { at: Date; by: string }) => ({ _id: new ObjectId(), slug, title: p.title, sections: b.sections, seo: b.seo, at: b.at, by: b.by });
    if (p.published && !(await versions().findOne({ slug }, { session: s }))) await versions().insertOne(row(p.published), { session: s });
    const live = { sections: p.draft.sections, seo: p.draft.seo, at: now, by }; await versions().insertOne(row(live), { session: s });
    await pages().updateOne({ _id: slug }, { $set: { published: live, draft: null, updatedAt: now }, $inc: { version: 1 } }, { session: s });
    const old = await versions().find({ slug }, { session: s, projection: { _id: 1 } }).sort({ at: -1, _id: -1 }).skip(KEEP).toArray(); if (old.length) await versions().deleteMany({ _id: { $in: old.map((x) => x._id) } }, { session: s });
    return p.version + 1;
  });
}
export async function dropDraft(slug: string, version: number) { const r = await pages().updateOne({ _id: slug, version, published: { $ne: null } }, { $set: { draft: null, updatedAt: new Date() }, $inc: { version: 1 } }); if (!r.matchedCount) throw clash(); }
/** Puts an old version into the draft, so it can be checked before visitors see it. */
export async function restore(slug: string, version: number, id: string, by: string) { const v = ObjectId.isValid(id) ? await versions().findOne({ _id: new ObjectId(id), slug }) : null; if (!v) throw new Error("This version no longer exists"); return saveDraft(slug, version, v, by); }
export async function createPage(slug: string, title: string, by: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error("Use small letters, numbers and dashes in the address"); if (await addressTaken(slug)) throw new Error("This address is already used");
  const now = new Date(); await pages().insertOne({ _id: slug, title, system: false, published: null, draft: { sections: [{ id: "text-1", type: "text", hidden: false, data: { ...blank(SECTIONS.text!.fields), title } }], seo: {}, at: now, by }, version: 1, updatedAt: now }); await freeAddress(slug);
}
/** Takes a page off the website and keeps it as a draft. */
export async function unpublish(slug: string, version: number) { const p = await pages().findOne({ _id: slug, version }); if (!p) throw clash(); if (p.system) throw new Error("This page is part of the shop and must stay online"); await pages().updateOne({ _id: slug, version }, { $set: { published: null, draft: p.draft ?? p.published, updatedAt: new Date() }, $inc: { version: 1 } }); }
