import { Eye } from "lucide-react";
import { SelectField } from "@/components/ui/select";
import { notFound } from "next/navigation";
import { ActForm } from "@/components/admin/act";
import { FormFaqs, FormPicture, FormRich, FormSeo } from "@/components/admin/fields";
import { Chip, Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { editArticle } from "@/server/actions/content";
import { articles } from "@/server/repos/content";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Guide" };
export default async function EditArticle({ params }: { params: Promise<{ slug: string }> }) {
  await pageRole("catalogue"); const slug = decodeURIComponent((await params).slug), isNew = slug === "new", a = isNew ? null : await articles().findOne({ _id: slug }); if (!isNew && !a) notFound(); const seen = a ? new Date(a.modified).toISOString() : "";
  return <><Top title={a?.title ?? "Write a guide"} sub={a ? <Chip t={a.status === "live" ? "Live" : "Draft"} k={a.status === "live" ? "g" : "n"} /> : undefined}>{a?.status === "live" && <a href={`/${a._id}/`} target="_blank" rel="noopener" className="btn btn-soft"><Eye size={18} aria-hidden />View on site</a>}</Top>{a?.review && <p className="mb-3.5 rounded-card bg-warnt px-5 py-4 text-warn">{a.review}</p>}
    <ActForm key={seen} action={editArticle.bind(null, a?._id ?? null)} className="grid items-start gap-3 xl:grid-cols-[1.7fr_1fr]"><input type="hidden" name="seen" value={seen} /><div className="grid min-w-0 gap-3.5"><Panel className="pt-5.5"><Pad className="grid gap-4"><Field name="title" label="Title" defaultValue={a?.title} required /><Field name="excerpt" label="Short answer or summary" area defaultValue={a?.excerpt} hint="Answer the question in one or two sentences. Google and AI assistants often quote this." /><FormRich name="html" label="Text" value={a?.html ?? ""} tall /></Pad></Panel><Panel title="Questions at the end"><Pad><FormFaqs name="faqs" value={a?.faqs ?? []} /></Pad></Panel></div>
      <div className="grid gap-3.5"><Panel title="Publish"><Pad className="grid gap-4"><SelectField label="Status" name="status" defaultValue={a?.status ?? "draft"} options={[{ v: "draft", l: "Draft, only staff see it" }, { v: "live", l: "Live on the website" }]} /><Field name="slug" label="Web address" optional={isNew} defaultValue={a?._id} hint={isNew ? "Empty: made from the title" : "If you change it, the old address leads to the new one"} /></Pad></Panel><Panel title="Picture"><Pad><FormPicture name="image" label="Main picture" value={a?.image ?? null} /></Pad></Panel><Panel title="How it looks on Google"><Pad><FormSeo title={a?.seo.title ?? ""} description={a?.seo.description ?? ""} path={`/${a?._id ?? "…"}/`} fallbackTitle={a?.title ?? "Title"} fallbackText={a?.excerpt ?? ""} /></Pad></Panel></div><div className="pointer-events-none sticky bottom-24 z-10 flex justify-end lg:bottom-0 lg:bg-white/95 lg:py-3 xl:col-span-2"><button className="btn btn-red pointer-events-auto max-lg:shadow-[0_12px_30px_-10px_rgb(15_16_19/.5)]">Save guide</button></div></ActForm></>;
}
