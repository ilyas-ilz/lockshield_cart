import { notFound } from "next/navigation";
import { PreviewBridge } from "@/components/admin/preview-bridge";
import { Sections } from "@/components/sections";
import { versions, pages } from "@/server/repos/pages";
import { safeId } from "@/server/repos/crm";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Preview", robots: { index: false, follow: false } };
/** Staff only: the draft exactly as visitors would see it. `?v=` shows an old version. */
export default async function Preview({ params, searchParams }: { params: Promise<{ slug: string[] }>; searchParams: Promise<{ v?: string }> }) {
  await pageRole("catalogue"); const slug = (await params).slug.join("/"), v = safeId((await searchParams).v ?? ""), p = await pages().findOne({ _id: slug }), body = v ? await versions().findOne({ _id: v, slug }) : (p?.draft ?? p?.published); if (!p || !body) notFound();
  return <><PreviewBridge /><Sections list={body.sections} title={p.title} /></>;
}
