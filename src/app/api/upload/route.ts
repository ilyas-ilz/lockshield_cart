import { env } from "@/env";
import { putObject } from "@/server/media";
import { allow } from "@/server/rate-limit";
import { extOf, FILE_TYPES, looksLike, MAX_FILE, readTicket } from "@/server/upload";
/** Only for computers without R2. With R2, files go straight there from the browser. */
export async function PUT(req: Request) {
  if (env.R2_BUCKET) return new Response(null, { status: 404 });
  if (!(await allow("upload-put", 12, 10))) return new Response("Too many files", { status: 429 });
  const key = readTicket(new URL(req.url).searchParams.get("ticket") ?? ""); if (!key) return new Response("Bad ticket", { status: 403 });
  const len = Number(req.headers.get("content-length") ?? 0); if (!len || len > MAX_FILE) return new Response("Too large", { status: 413 });
  if (req.headers.get("content-type") !== FILE_TYPES[extOf(key)]) return new Response("Wrong file type", { status: 415 });
  const b = Buffer.from(await req.arrayBuffer()); if (b.length > MAX_FILE || !looksLike(extOf(key), b)) return new Response("Bad file", { status: 415 });
  await putObject(key, b, FILE_TYPES[extOf(key)]!); return new Response(null, { status: 204 });
}
