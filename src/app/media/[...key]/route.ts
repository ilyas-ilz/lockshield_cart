import { SAFE_KEY } from "@/core/media-url";
import { calm } from "@/server/rate-limit";
import { env } from "@/env";
/** Exactly the names our own pictures get. Anything else is refused before storage is asked, so nobody can go looking for other files. */
const PICTURE = /^public\/img\/[a-z0-9-]{8,80}-(320|640|1200)\.webp$/;
const gone = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60", "CDN-Cache-Control": "public, max-age=300" } });
/** Serves public pictures from local storage, or points to the R2 address when one is set. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/").replace(/\/$/, "");
  if (!SAFE_KEY.test(key) || !PICTURE.test(key)) return gone();
  /* Same priority as imageUrl (public name first), so this redirect and direct
     picture addresses can never point at different places. */
  const base = (env.NEXT_PUBLIC_MEDIA_BASE_URL || env.MEDIA_BASE_URL).replace(/\/+$/, "");
  if (base.startsWith("https://")) return new Response(null, { status: 308, headers: { Location: `${base}/${key}`, "Cache-Control": "public, max-age=3600" } });
  /* Storage code loads only when pictures are served from here, so the redirect above never touches it. */
  const { getObject } = await import("@/server/media");
  const f = await getObject(key); if (!f) return (await calm("media")) ? gone() : new Response("Too many requests", { status: 429, headers: { "Retry-After": "60" } });
  return new Response(new Uint8Array(f), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "CDN-Cache-Control": "public, max-age=31536000, immutable" } });
}
