import Link from "next/link";
import { Plus } from "lucide-react";
import { Chip, Panel, RowLink, Table, Top, when } from "@/components/admin/ui";
import { pages } from "@/server/repos/pages";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Pages" };
export default async function Pages() {
  await pageRole("catalogue"); const l = await pages().find({}, { projection: { title: 1, updatedAt: 1, system: 1, "published.at": 1, "published.by": 1, "draft.at": 1, "draft.by": 1 } }).toArray(), main = ["home", "services", "request-a-quote", "contact", "about-us"], rank = (id: string) => (main.includes(id) ? main.indexOf(id) : id.startsWith("services/") ? 20 : 10); l.sort((a, b) => rank(a._id) - rank(b._id) || a._id.localeCompare(b._id));
  return <><Top title="Pages" sub="Change text, pictures, products and order of sections on every page. Nothing is public until you publish."><Link href="/admin/pages/new/" className="btn btn-red"><Plus size={18} aria-hidden />New page</Link></Top><Panel><Table cols={[{ h: "Page" }, { h: "Status", side: true }, { h: "Last published", off: true }, { h: "By", off: true }]} rows={l.map((p) => ({ key: p._id, cells: [<RowLink key="a" href={`/admin/pages/edit/${p._id}/`} sub={p._id === "home" ? "/" : `/${p._id}/`}>{p.title}</RowLink>, <span key="s" className="flex flex-wrap gap-1.5 max-md:justify-end">{p.published ? <Chip t="Live" k="g" /> : <Chip t="Offline" />}{p.draft && <Chip t="Draft" k="a" />}</span>, when(p.published?.at), p.published?.by ?? ""] }))} /></Panel>
    <p className="mx-1.5 mt-3.5 text-sm text-mut">The top menu, footer, phone numbers and product page points are in <Link href="/admin/settings/" className="underline">Settings</Link>. Product, category and guide pages have their own editors.</p></>;
}
