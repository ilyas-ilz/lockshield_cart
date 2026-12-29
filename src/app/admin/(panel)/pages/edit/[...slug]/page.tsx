import { notFound } from "next/navigation";
import { PageEditor } from "@/components/admin/page-editor";
import { SECTIONS } from "@/core/sections";
import { pages } from "@/server/repos/pages";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Edit page" };
export default async function EditPage({ params }: { params: Promise<{ slug: string[] }> }) { await pageRole("catalogue"); const slug = (await params).slug.join("/"), p = await pages().findOne({ _id: slug }), b = p?.draft ?? p?.published; if (!p || !b) notFound(); return <PageEditor key={slug} slug={slug} path={slug === "home" ? "/" : `/${slug}/`} start={{ title: p.title, seo: b.seo ?? {}, sections: b.sections }} version={p.version} hasDraft={!!p.draft} live={!!p.published} defs={Object.values(SECTIONS)} />; }
