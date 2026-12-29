import { has } from "@/core/access";
import { getObject, openAs, privateLink } from "@/server/media";
import { leads } from "@/server/repos/people";
import { conversations, messages } from "@/server/repos/conversations";
import { safeId } from "@/server/repos/crm";
import { routeStaff } from "@/server/staff";
/** Private files open only for staff who may see the record they belong to. */
export async function GET(req: Request) {
  const s = await routeStaff("hr", "sales", "orders"), q = new URL(req.url).searchParams, no = new Response("Not found", { status: 404 }); if (!s) return no; let key: string | null = null, name = "file";
  const lead = safeId(q.get("lead") ?? ""), msg = safeId(q.get("message") ?? "");
  if (lead) { if (!has(s.roles, ["hr", "sales"])) return no; const l = await leads().findOne({ _id: lead }); if (!l || (s.own && l.ownerId !== s.id)) return no; key = l.fileKey; name = l.fileName ?? name; }
  else if (msg) { const m = await messages().findOne({ _id: msg }), c = m && (await conversations().findOne({ _id: m.conversationId })); if (!c || (s.own && c.ownerId !== s.id)) return no; key = m.mediaKey; }
  if (!key) return no; const link = await privateLink(key, name); if (link) return Response.redirect(link); const b = await getObject(key); if (!b) return no; const o = openAs(key, name);
  return new Response(new Uint8Array(b), { headers: { "Content-Type": o.type, "Content-Disposition": o.disposition, "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
