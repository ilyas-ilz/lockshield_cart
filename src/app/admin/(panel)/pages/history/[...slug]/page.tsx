import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActButton } from "@/components/admin/act";
import { Panel, Table, Top, when, Who } from "@/components/admin/ui";
import { discardDraft, restorePage, takeOffline } from "@/server/actions/content";
import { KEEP, pages, versions } from "@/server/repos/pages";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Old versions" };
export default async function History({ params }: { params: Promise<{ slug: string[] }> }) {
  await pageRole("catalogue"); const slug = (await params).slug.join("/"), p = await pages().findOne({ _id: slug }); if (!p) notFound(); const l = await versions().find({ slug }).sort({ at: -1, _id: -1 }).limit(KEEP).toArray();
  return <><Top title={`${p.title}: old versions`} sub={`The last ${KEEP} published versions are kept. Bring one back if a change went wrong.`}><Link href={`/admin/pages/edit/${slug}/`} className="btn btn-red">Back to editing</Link>{p.draft && p.published && <ActButton action={discardDraft.bind(null, slug, p.version)} ask={{ title: "Remove your unpublished changes?", text: "The page goes back to what visitors see now. This cannot be undone.", yes: "Remove changes", danger: true }}>Remove unpublished changes</ActButton>}{p.published && !p.system && <ActButton action={takeOffline.bind(null, slug, p.version)} ask={{ title: "Take this page offline?", text: "Visitors will see that the page is not here. You can publish it again later.", yes: "Take offline", danger: true }}>Take page offline</ActButton>}</Top>
    <Panel><Table empty="Versions appear here after you publish for the first time" cols={[{ h: "Published" }, { h: "By", bare: true }, { h: "Parts", r: true }, { h: "" }]} rows={l.map((v, i) => ({ key: String(v._id), cells: [<strong key="a" className="font-semibold">{when(v.at)}{i === 0 && p.published && " (live now)"}</strong>, <Who key="w" name={v.by} />, `${v.sections.filter((s) => !s.hidden).length}`, <span key="x" className="flex flex-wrap gap-2 md:justify-end"><a href={`/preview/${slug}/?v=${v._id}`} target="_blank" rel="noopener" className="btn btn-soft">Look</a>{(i > 0 || p.draft) && <ActButton ask={{ title: "Bring back this version?", text: "It opens as a draft. Visitors see it only after you publish.", yes: "Bring it back", no: "Cancel" }} action={restorePage.bind(null, slug, p.version, String(v._id))}>Bring back</ActButton>}</span>] }))} /></Panel></>;
}
