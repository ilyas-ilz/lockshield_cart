import { aed } from "@/core/money";
import { vatNote } from "@/core/pricing";
import { listCached } from "@/server/cached";
import { calm } from "@/server/rate-limit";
export async function GET(req: Request) {
  if (!(await calm("suggest"))) return Response.json([], { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
  const items = q.length < 2 ? [] : (await listCached({ q, page: 1 })).items.slice(0, 7);
  /* Named fields only: slug, name and the public price with its VAT note. Never cost/margin. */
  return Response.json(items.map((p) => ({ slug: p.slug, name: p.name, price: p.priceFils === null ? "Ask for price" : `${aed(p.priceFils)} ${vatNote(p)}` })), { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
