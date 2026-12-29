import Link from "next/link";
import { MarkRead } from "@/components/admin/refresh";
import { Empty, Pager, Panel, Top, when } from "@/components/admin/ui";
import { clampPage, pageHref, parsePaging } from "@/core/paging";
import type { Notice } from "@/server/crm-types";
import { readNotices } from "@/server/actions/crm";
import { col } from "@/server/db";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Alerts" };
export default async function Notices({ searchParams }: { searchParams: Promise<{ page?: string; per?: string }> }) {
  const s = await pageRole(), { page: asked, per } = parsePaging(await searchParams), c = col<Notice>("notices"), total = await c.countDocuments({ staffId: s.id }), kept = clampPage(asked, total, per), l = await c.find({ staffId: s.id }).sort({ at: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(), h = (o: Record<string, string | undefined>) => pageHref("/admin/notices/", { per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Alerts" sub="New leads, tasks and reminders for you." />{l.some((n) => !n.readAt) && <MarkRead action={readNotices} />}<Panel>{l.length ? <ul>{l.map((n) => <li key={String(n._id)} className="border-t border-line first:border-0"><Link href={n.href} className="flex min-h-14 items-center gap-3 px-4.5 py-3 hover:bg-soft"><span aria-label={n.readAt ? undefined : "New"} className={`size-2.5 shrink-0 rounded-full ${n.readAt ? "bg-line" : "bg-red"}`} /><span className={`flex-1 ${n.readAt ? "" : "font-semibold"}`}>{n.text}</span><span className="text-sm whitespace-nowrap text-mut">{when(n.at)}</span></Link></li>)}</ul> : <Empty>No alerts yet.</Empty>}</Panel><Pager page={kept.page} pages={kept.pages} total={total} per={per} href={(n) => h({ page: n > 1 ? String(n) : undefined })} perHref={(n) => h({ per: n !== 25 ? String(n) : undefined, page: undefined })} /></>;
}
