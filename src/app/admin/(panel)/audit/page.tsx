import type { ObjectId } from "mongodb";
import { GoSelect } from "@/components/admin/go-select";
import { Pager, Panel, Table, Top, when, Who } from "@/components/admin/ui";
import { clampPage, one, pageHref, parsePaging } from "@/core/paging";
import { col } from "@/server/db";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Change history" };
type AuditRow = { _id: ObjectId; staffId: string; name: string; action: string; target: string; change?: string; at: Date };
export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("admin"); const q = one(await searchParams), staff = await listStaff(true), who = staff.find((s) => s.id === q.who)?.id, { page: asked, per } = parsePaging(q), w = who ? { staffId: who } : {}, c = col<AuditRow>("auditLog"), n = await c.countDocuments(w), kept = clampPage(asked, n, per), rows = await c.find(w).sort({ at: -1, _id: -1 }).skip(kept.skip).limit(per).toArray(), h = (o: Record<string, string | undefined>) => pageHref("/admin/audit/", { who, per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Change history" sub="Who changed what, and when. Nobody can change this list."><GoSelect label="Person" value={who ?? ""} options={[{ v: "", l: "Everyone", href: h({ who: undefined }) }, ...staff.map((s) => ({ v: s.id, l: s.name, href: h({ who: s.id }) }))]} /></Top><Panel><Table empty="No changes yet" cols={[{ h: "What" }, { h: "Who", bare: true }, { h: "When", bare: true }, { h: "On", w: true }, { h: "Details", w: true }]} rows={rows.map((r) => ({ key: String(r._id), cells: [<strong key="a" className="font-semibold">{r.action}</strong>, <Who key="w" name={r.name} />, <span key="d" className="whitespace-nowrap">{when(r.at)}</span>, <span key="t" className="break-all">{r.target}</span>, r.change ? <details key="d"><summary className="inline-flex min-h-9 items-center underline">Show</summary><code className="block max-w-xl text-sm break-all whitespace-pre-wrap">{r.change}</code></details> : ""] }))} /></Panel><Pager page={kept.page} pages={kept.pages} total={n} per={per} href={(p) => h({ page: p > 1 ? String(p) : undefined })} perHref={(p) => h({ per: p !== 25 ? String(p) : undefined, page: undefined })} /></>;
}
