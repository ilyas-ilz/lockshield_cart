import { env } from "@/env";
import { putObject } from "@/server/media";
import { MAX_FILE, readTicket } from "@/server/upload";
/** Only for computers without R2. With R2, files go straight there from the browser. */
export async function PUT(req: Request) {
  if (env.R2_BUCKET) return new Response(null, { status: 404 });
  const key = readTicket(new URL(req.url).searchParams.get("ticket") ?? ""); if (!key) return new Response("Bad ticket", { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE) return new Response("Too large", { status: 413 });
  const b = Buffer.from(await req.arrayBuffer()); if (b.length > MAX_FILE) return new Response("Too large", { status: 413 });
  await putObject(key, b, req.headers.get("content-type") ?? "application/octet-stream"); return new Response(null, { status: 204 });
}
