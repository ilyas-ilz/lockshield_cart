import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { validMetaSignature } from "@/core/signature";
import { env } from "@/env";
import { saveMedia } from "@/server/whatsapp/client";
import { ingest } from "@/server/whatsapp/ingest";
const same = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
/* Meta sends at most 3 MB. Anything larger is refused before it is read. */
const MAX = 3 * 1024 * 1024;
/** Meta calls this once to prove the address is ours. */
export async function GET(req: Request) { const q = new URL(req.url).searchParams; return env.WHATSAPP_VERIFY_TOKEN && q.get("hub.mode") === "subscribe" && same(q.get("hub.verify_token") ?? "", env.WHATSAPP_VERIFY_TOKEN) ? new Response(q.get("hub.challenge") ?? "") : new Response("No", { status: 403 }); }
export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return new Response("Too large", { status: 413 });
  const raw = await req.text(); if (!env.WHATSAPP_APP_SECRET || !validMetaSignature(raw, req.headers.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET)) return new Response("Bad signature", { status: 401 });
  let body: unknown; try { body = JSON.parse(raw); } catch { return new Response("Bad body", { status: 400 }); }
  // Saved before answering. If saving fails, Meta sends it again, and repeats are ignored.
  const media = await ingest(body); after(async () => { for (const m of media) await saveMedia(m.messageId, m.mediaId).catch((e) => console.error("Media not saved", (e as Error).message)); });
  return new Response("ok");
}
