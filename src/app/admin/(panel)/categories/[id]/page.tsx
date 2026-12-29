import { Eye } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActButton, ActForm } from "@/components/admin/act";
import { FormFaqs, FormPicture, FormRich, FormSeo } from "@/components/admin/fields";
import { Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { editCategory, removeCategory } from "@/server/actions/content";
import { categories } from "@/server/repos/catalog";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Category" };
export default async function EditCategory({ params }: { params: Promise<{ id: string }> }) {
  await pageRole("catalogue"); const c = await categories().findOne({ _id: Number((await params).id) || -1 }); if (!c) notFound(); const path = `/product-category/${c.path}/`;
  return <><Top title={c.name} sub={<Link href={`/admin/products/?cat=${c._id}`} className="underline">{c.count.toLocaleString("en-US")} products</Link>}><a href={path} target="_blank" rel="noopener" className="btn btn-soft"><Eye size={18} aria-hidden />View on site</a>{c.count === 0 && <ActButton action={removeCategory.bind(null, c._id)} ask={{ title: "Remove this category?", text: "It has no products. Its page will stop working.", yes: "Remove category", danger: true }}>Remove</ActButton>}</Top>
    <ActForm key={String(c.updatedAt)} action={editCategory.bind(null, c._id)} className="grid items-start gap-3 xl:grid-cols-[1.7fr_1fr]"><div className="grid min-w-0 gap-3.5"><Panel id="intro" title="Top of the page"><Pad className="grid gap-4"><Field name="name" label="Name" defaultValue={c.name} required /><Field name="intro" label="Short intro above the products" area defaultValue={c.intro} hint="One or two sentences: what it is and who needs it" /></Pad></Panel><Panel id="content" title="Below the products"><Pad className="grid gap-5"><FormRich name="body" label="Longer text" value={c.bodyHtml} /><FormFaqs name="faqs" value={c.faqs} /></Pad></Panel></div>
      <div className="grid gap-3.5"><Panel title="Picture"><Pad><FormPicture name="image" label="Shown on category tiles" value={c.imageKey ? { key: c.imageKey, alt: c.name } : null} /></Pad></Panel><Panel title="How it looks on Google"><Pad><FormSeo title={c.seo.title ?? ""} description={c.seo.description ?? ""} path={path} fallbackTitle={`${c.name} in Dubai and the UAE | Lock Shield Cart`} fallbackText={c.intro} /></Pad></Panel></div><div className="pointer-events-none sticky bottom-24 z-10 flex justify-end lg:bottom-0 lg:bg-white/95 lg:py-3 xl:col-span-2"><button className="btn btn-red pointer-events-auto max-lg:shadow-[0_12px_30px_-10px_rgb(15_16_19/.5)]">Save category</button></div></ActForm></>;
}
