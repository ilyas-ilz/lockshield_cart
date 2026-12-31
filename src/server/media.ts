import { createHash } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { SAFE_KEY } from "@/core/media-url";
import { env } from "@/env";
/* sharp and node:fs are loaded lazily inside the functions that need them: sharp is a native
   binary that does not exist on Cloudflare Workers, and a top-level import would crash every
   route that touches this module (including public picture serving) at load time. */
import { extOf, FILE_TYPES } from "./upload";
import type { Image } from "./types";

/** Cloudflare R2 when its settings exist, otherwise the local .data/media folder. */
const r2 = env.R2_ENDPOINT && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
  ? new S3Client({ region: "auto", endpoint: env.R2_ENDPOINT, forcePathStyle: true, credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY } })
  : null;
export { SAFE_KEY };
const local = async (key: string) => {
  if (!SAFE_KEY.test(key)) throw new Error("Bad file name");
  const path = (await import("node:path")).default;
  return path.join(path.resolve(/* turbopackIgnore: true */ process.cwd(), ".data/media"), key);
};
export async function putObject(key: string, body: Buffer, type: string) {
  if (r2) { await r2.send(new PutObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key, Body: body, ContentType: type, CacheControl: key.startsWith("public/") ? "public, max-age=31536000, immutable" : "private, no-store" })); return; }
  const [{ mkdir, writeFile }, path] = await Promise.all([import("node:fs/promises"), import("node:path")]);
  const f = await local(key); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, body);
}
export async function getObject(key: string): Promise<Buffer | null> {
  if (!SAFE_KEY.test(key)) return null;
  try {
    if (r2) { const r = await r2.send(new GetObjectCommand({ Bucket: env.R2_BUCKET, Key: env.R2_FOLDER + key })); return Buffer.from(await r.Body!.transformToByteArray()); }
    const { readFile } = await import("node:fs/promises");
    return await readFile(await local(key));
  } catch (e) {
    /* A missing picture and a broken storage setup both answer 404 to the browser;
       the server log is the only place they can be told apart. Names and codes only, never keys. */
    const err = e as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
    console.error("media getObject failed", { key, bucket: env.R2_BUCKET, folder: env.R2_FOLDER, r2: !!r2, error: err.name, code: err.Code, status: err.$metadata?.httpStatusCode });
    return null;
  }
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
  const sharp = (await import("sharp")).default;
  const src = sharp(body, { limitInputPixels: 50_000_000 }).rotate();
  const key = "public/img/" + createHash("sha256").update(body).digest("hex").slice(0, 20);
  let w = 0, h = 0;
  for (const width of WIDTHS) {
    const o = await src.clone().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
    await putObject(`${key}-${width}.webp`, o.data, "image/webp"); w = o.info.width; h = o.info.height;
  }
  return { key, alt, w, h };
}
