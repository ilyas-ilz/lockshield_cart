import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { env } from "@/env";
import { extOf, FILE_TYPES } from "./upload";
import type { Image } from "./types";

/** Cloudflare R2 when its settings exist, otherwise the local .data/media folder. */
const r2 = env.R2_ENDPOINT && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
  ? new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } })
  : null;
const ROOT = path.resolve(/* turbopackIgnore: true */ process.cwd(), ".data/media");
/** No dots in a row, so a name can never climb to another folder. */
export const SAFE_KEY = /^(public|private)\/(?!.*\.\.)[a-z0-9][a-z0-9/_.-]*$/;
const local = (key: string) => {
  if (!SAFE_KEY.test(key)) throw new Error("Bad file name");
  return path.join(ROOT, key);
};
export async function putObject(key: string, body: Buffer, type: string) {
  if (r2) { await r2.send(new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key, Body: body, ContentType: type, CacheControl: key.startsWith("public/") ? "public, max-age=31536000, immutable" : "private, no-store" })); return; }
  const f = local(key); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, body);
}
export async function getObject(key: string): Promise<Buffer | null> {
  if (!SAFE_KEY.test(key)) return null;
  try {
    if (r2) { const r = await r2.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key })); return Buffer.from(await r.Body!.transformToByteArray()); }
    return await readFile(local(key));
  } catch { return null; }
}
/** How a private file may open. Photos show in the browser; everything else is only downloaded, whatever the sender called it. */
export function openAs(key: string, name: string) {
  const ext = extOf(key) || "bin", img = ["jpg", "jpeg", "png", "webp"].includes(ext), base = name.replace(/[\u0000-\u001f\u007f"\\/:*?<>|]/g, " ").replace(new RegExp(`\\.${ext}$`, "i"), "").replace(/\.+/g, " ").trim().slice(0, 100) || "file";
  return { type: img ? FILE_TYPES[ext]! : "application/octet-stream", disposition: `${img ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(`${base}.${ext}`).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())}` };
}
export const privateLink = (key: string, name: string) => { if (!r2 || !SAFE_KEY.test(key)) return null; const o = openAs(key, name); return getSignedUrl(r2, new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key, ResponseContentType: o.type, ResponseContentDisposition: o.disposition, ResponseCacheControl: "private, no-store" }), { expiresIn: 120 }); };

/** A short-lived address the browser can upload one private file to. Null means R2 is not set up. */
export const uploadLink = (key: string, size: number, type: string) => (r2 ? getSignedUrl(r2, new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key, ContentLength: size, ContentType: type }), { expiresIn: 600 }) : null);

export const WIDTHS = [320, 640, 1200] as const;
/** Stores three WebP sizes named by content, so the same picture is never stored twice. */
export async function putImage(body: Buffer, alt: string): Promise<Image> {
  const src = sharp(body, { limitInputPixels: 50_000_000 }).rotate();
  const key = "public/img/" + createHash("sha256").update(body).digest("hex").slice(0, 20);
  let w = 0, h = 0;
  for (const width of WIDTHS) {
    const o = await src.clone().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    await putObject(`${key}-${width}.webp`, o.data, "image/webp"); w = o.info.width; h = o.info.height;
  }
  return { key, alt, w, h };
}
