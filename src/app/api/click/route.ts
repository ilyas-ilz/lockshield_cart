import { col } from "@/server/db";
import { calm } from "@/server/rate-limit";
/** Counts taps on WhatsApp buttons per day, place and page. No personal details are kept. */
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > 2000 || !(await calm("click"))) return new Response(null, { status: 204 });
  const b = (await req.text()).slice(0, 400); let j: { place?: unknown; page?: unknown } = {}; try { j = JSON.parse(b); } catch { return new Response(null, { status: 204 }); }
  const place = String(j.place ?? "").replace(/[^a-z-]/g, "").slice(0, 20), page = String(j.page ?? "").slice(0, 200); if (!place || !/^\/[\w\-./%]*$/.test(page)) return new Response(null, { status: 204 });
  await col("clicks").updateOne({ day: new Date().toISOString().slice(0, 10), place, page } as any, { $inc: { n: 1 }, $set: { at: new Date() } } as any, { upsert: true });
  return new Response(null, { status: 204 });
}
