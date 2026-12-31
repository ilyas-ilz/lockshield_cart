import { ActButton, ActForm } from "@/components/admin/act";
import { SearchForm } from "@/components/admin/search-form";
import { Fold, Pad, Pager, Panel, Table, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { newRedirect, removeRedirect } from "@/server/actions/content";
import { clampPage, one, pageHref, parsePaging } from "@/core/paging";
import { like } from "@/server/repos/crm";
import { redirects } from "@/server/repos/content";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Old links" };
export default async function Redirects({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("catalogue"); const p = one(await searchParams), q = (p.q ?? "").slice(0, 120), { page: asked, per } = parsePaging(p), w: any = q ? { $or: [{ _id: like(q) }, { to: like(q) }] } : {}, n = await redirects().countDocuments(w), kept = clampPage(asked, n, per), l = await redirects().find(w).sort({ at: -1, _id: 1 }).skip(kept.skip).limit(per).toArray(), h = (o: Record<string, string | undefined>) => pageHref("/admin/redirects/", { q: q || undefined, per: per !== 25 ? String(per) : undefined }, o);
  return <><Top title="Old links" sub="When a page moves, its old address leads to the new one. So saved links and Google results keep working." />
    <div className="mb-3"><Fold title="Add an old link" now="When you moved or removed a page yourself"><Pad className="!pt-4"><ActForm action={newRedirect} reset className="grid items-end gap-4 md:grid-cols-[1fr_1fr_auto]"><Field name="from" label="Old address" placeholder="/old-page/" required /><Field name="to" label="Leads to" placeholder="/new-page/" required /><button className="btn btn-red">Save link</button></ActForm></Pad></Fold></div>
    <div className="mb-3 lg:max-w-md"><SearchForm action="/admin/redirects/" q={q} label="Old or new address" hidden={{ per: per !== 25 ? String(per) : undefined }} /></div>
    <Panel><Table empty="No link matches" cols={[{ h: "Old address", w: true }, { h: "Leads to", w: true }, { h: "Added by", off: true }, { h: "" }]} rows={l.map((r) => ({ key: r._id, cells: [<span key="a" className="font-medium break-all">/{r._id}/</span>, <a key="b" href={r.to} target="_blank" rel="noopener" className="inline-flex min-h-8 items-center break-all text-blue hover:underline">{r.to}</a>, <span key="w" className="whitespace-nowrap">{r.by}</span>, <ActButton key="c" action={removeRedirect.bind(null, r._id)} ask={{ title: "Remove this link?", text: "The old address will stop working for visitors and Google.", yes: "Remove link", danger: true }} label={`Remove ${r._id}`}>Remove</ActButton>] }))} /></Panel><Pager page={kept.page} pages={kept.pages} total={n} per={per} href={(x) => h({ page: x > 1 ? String(x) : undefined })} perHref={(x) => h({ per: x !== 25 ? String(x) : undefined, page: undefined })} /></>;
}
