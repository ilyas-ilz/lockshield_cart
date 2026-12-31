import { SelectField } from "@/components/ui/select";
import { notFound } from "next/navigation";
import { ActForm } from "@/components/admin/act";
import { FormFaqs, FormPicture, FormRich, FormSeo } from "@/components/admin/fields";
import { Chip, Fold, Note, Pad, Panel, Top, Two } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { editArticle } from "@/server/actions/content";
import { articles } from "@/server/repos/content";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Guide" };
export default async function EditArticle({ params }: { params: Promise<{ slug: string }> }) {
  await pageRole("catalogue"); const slug = decodeURIComponent((await params).slug), isNew = slug === "new", a = isNew ? null : await articles().findOne({ _id: slug }); if (!isNew && !a) notFound(); const seen = a ? new Date(a.modified).toISOString() : "";
  return <><Top title={a?.title ?? "Write a guide"} sub={a ? <Chip t={a.status === "live" ? "On the website" : "Not public"} k={a.status === "live" ? "g" : "n"} /> : "Answer one question customers often ask."}>{a?.status === "live" && <a href={`/${a._id}/`} target="_blank" rel="noopener" className="btn btn-soft">See it on the website</a>}</Top>{a?.review && <Note>{a.review}</Note>}
    <ActForm key={seen} action={editArticle.bind(null, a?._id ?? null)}><input type="hidden" name="seen" value={seen} /><Two side={<><Panel title="Who can see it"><Pad><SelectField label="Status" name="status" defaultValue={a?.status ?? "draft"} options={[{ v: "draft", l: "Only staff" }, { v: "live", l: "Everyone, on the website" }]} /></Pad></Panel>
        <Panel title="Picture"><Pad><FormPicture name="image" label="Main picture" value={a?.image ?? null} /></Pad></Panel>
        <Panel title="Questions at the end"><Pad><FormFaqs name="faqs" value={a?.faqs ?? []} /></Pad></Panel>
        <Fold title="Google and web address" now={a ? `/${a._id}/` : "Made from the title"}><Pad className="!pt-3 grid gap-4"><FormSeo title={a?.seo.title ?? ""} description={a?.seo.description ?? ""} path={`/${a?._id ?? "…"}/`} fallbackTitle={a?.title ?? "Title"} fallbackText={a?.excerpt ?? ""} /><Field name="slug" label="Web address" optional={isNew} defaultValue={a?._id} hint={isNew ? "Empty: made from the title" : "If you change it, the old address leads to the new one"} /></Pad></Fold></>}>
      <Panel title="Text"><Pad className="grid gap-4"><Field name="title" label="Title" defaultValue={a?.title} required /><Field name="excerpt" label="Short answer" area defaultValue={a?.excerpt} hint="Answer the question in one or two sentences. Google often shows this." /><FormRich name="html" label="Full text" value={a?.html ?? ""} tall /></Pad></Panel></Two>
      <div className="savebar"><span className="mr-auto text-mut max-lg:hidden">Changes count only after you save.</span><button className="btn btn-red max-lg:flex-1">Save guide</button></div></ActForm></>;
}
