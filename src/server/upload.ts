import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/env";
export const MAX_FILE = 15 * 1024 * 1024;
export const FILE_TYPES: Record<string, string> = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel", csv: "text/csv", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };
export const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]{2,5})$/)?.[1] ?? "";
const sign = (s: string) => createHmac("sha256", env.BETTER_AUTH_SECRET).update("upload:" + s).digest("base64url");
/** A ticket proves this server chose the file name, so nobody can attach someone else's file. */
const bindHash = (bind?: string) => bind ? createHmac("sha256", env.BETTER_AUTH_SECRET).update("bind:" + bind).digest("base64url").slice(0, 16) : "";
export function newTicket(ext: string, bind?: string) { const key = `private/boq/${new Date().toISOString().slice(0, 7)}/${randomBytes(16).toString("hex")}.${ext}`, exp = Date.now() + 900_000, b = bindHash(bind); return { key, ticket: `${key}|${exp}|${b}|${sign(`${key}|${exp}|${b}`)}` }; }
export function readTicket(t: string, bind?: string): string | null {
  const parts = t.split("|"); const [key, exp] = parts; const mac = parts.at(-1), b = parts.length === 4 ? parts[2]! : "";
  if (!key || !exp || !mac) return null;
  if (bind && b !== bindHash(bind)) return null;
  const want = sign(parts.length === 4 ? `${key}|${exp}|${b}` : `${key}|${exp}`); if (mac.length !== want.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
  return Number(exp) > Date.now() ? key : null;
}
/** Checks the first bytes, because a file name can say anything. */
export function looksLike(ext: string, b: Buffer) {
  const hex = b.subarray(0, 4).toString("hex"), at = (i: number, s: string) => b.subarray(i, i + s.length).toString("latin1") === s;
  switch (ext) { case "pdf": return at(0, "%PDF"); case "xlsx": return hex === "504b0304"; case "xls": return hex === "d0cf11e0"; case "png": return hex === "89504e47"; case "jpg": case "jpeg": return hex.startsWith("ffd8ff"); case "webp": return at(8, "WEBP"); case "heic": return at(4, "ftyp"); case "csv": return !b.subarray(0, 4000).includes(0); default: return false; }
}
