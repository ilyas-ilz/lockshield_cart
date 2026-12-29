import { revalidateTag } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { env } from "@/env";
import { ensureIndexes } from "@/server/indexes";
import { mixShelf } from "@/server/repos/shelf";
import { runReminders } from "@/server/repos/reminders";
export const dynamic = "force-dynamic"; export const maxDuration = 60;
export async function GET(req: Request) {
  if (!env.CRON_SECRET) return Response.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? ""), want = Buffer.from(`Bearer ${env.CRON_SECRET}`); if (got.length !== want.length || !timingSafeEqual(got, want)) return new Response("Not allowed", { status: 401 });
  const r = await runReminders(), now = new Date(), nightly = now.getUTCHours() === 0 && now.getUTCMinutes() < 15; if (!nightly) return Response.json(r); await ensureIndexes().catch((e) => console.error("Indexes not updated", (e as Error).message)); const shelf = await mixShelf(); revalidateTag("products", "max"); return Response.json({ ...r, shelf });
}
