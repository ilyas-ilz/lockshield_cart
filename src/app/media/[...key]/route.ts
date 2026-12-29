import { getObject, SAFE_KEY } from "@/server/media";
import { env } from "@/env";
/** Serves public pictures from local storage, or points to the R2 address when one is set. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/").replace(/\/$/, "");
  if (!SAFE_KEY.test(key) || !key.startsWith("public/")) return new Response("Not found", { status: 404 });
  if (env.MEDIA_BASE_URL.startsWith("https://")) return Response.redirect(`${env.MEDIA_BASE_URL}/${key}`, 308);
  const f = await getObject(key);
  return f ? new Response(new Uint8Array(f), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } }) : new Response("Not found", { status: 404 });
}
