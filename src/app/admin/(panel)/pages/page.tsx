import Link from "@/components/link";
import { Chip, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { pages } from "@/server/repos/pages";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Pages" };
export default async function Pages() {
  await pageRole("catalogue"); const l = await pages().find({}, { projection: { title: 1, updatedAt: 1, system: 1, "published.at": 1, "published.by": 1, "draft.at": 1, "draft.by": 1 } }).toArray(), main = ["home", "services", "request-a-quote", "contact", "about-us"], rank = (id: string) => (main.includes(id) ? main.indexOf(id) : id.startsWith("services/") ? 20 : 10); l.sort((a, b) => rank(a._id) - rank(b._id) || a._id.localeCompare(b._id));
  return <><Top title="Pages" sub="Change the text and pictures of the website. Visitors see a change only after you press Publish."><Link href="/admin/pages/new/" className="btn btn-red">New page</Link></Top><Panel><Table cols={[{ h: "Page" }, { h: "Status", side: true }, { h: "Last published", off: true }, { h: "By", off: true }]} rows={l.map((p) => ({ key: p._id, cells: [<RowLink key="a" href={`/admin/pages/edit/${p._id}/`} sub={p._id === "home" ? "/" : `/${p._id}/`}>{p.title}</RowLink>, <span key="s" className="flex flex-wrap gap-x-4 gap-y-1 max-md:justify-end">{p.published ? <Chip t="On the website" k="g" /> : <Chip t="Not public" />}{p.draft && <Chip t="Changes not published" k="a" />}</span>, when(p.published?.at), p.published?.by ?? ""] }))} /></Panel>
    <p className="mt-2.5 text-[.9375rem] text-mut">The menu, the footer and the phone numbers are in Settings, which an admin can open.</p></>;
}
