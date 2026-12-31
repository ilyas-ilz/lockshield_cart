import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ActButton, ActForm } from "@/components/admin/act";
import { FormFaqs, FormPicture, FormRich, FormSeo } from "@/components/admin/fields";
import { Fold, Pad, Panel, Top, Two } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { editCategory, removeCategory } from "@/server/actions/content";
import { categories } from "@/server/repos/catalog";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Category" };
export default async function EditCategory({ params }: { params: Promise<{ id: string }> }) {
  await pageRole("catalogue"); const c = await categories().findOne({ _id: Number((await params).id) || -1 }); if (!c) notFound(); const path = `/product-category/${c.path}/`;
  return <><Top title={c.name} sub={<Link href={`/admin/products/?cat=${c._id}`} className="font-semibold text-blue hover:underline">{c.count.toLocaleString("en-US")} {c.count === 1 ? "product" : "products"}</Link>}>{c.count === 0 && <ActButton action={removeCategory.bind(null, c._id)} ask={{ title: "Delete this category?", text: "It has no products. Its old web address leads to the category above it.", yes: "Delete category", danger: true }}>Delete</ActButton>}<a href={path} target="_blank" rel="noopener" className="btn btn-soft">See it in the shop</a></Top>
    <ActForm key={String(c.updatedAt)} action={editCategory.bind(null, c._id)}><Two side={<><Panel title="Picture"><Pad><FormPicture name="image" label="Shown on the category tile" value={c.imageKey ? { key: c.imageKey, alt: c.name } : null} /></Pad></Panel>
        <Fold title="On Google" now={c.seo.title || "Made from the name and intro"}><Pad className="!pt-3"><FormSeo title={c.seo.title ?? ""} description={c.seo.description ?? ""} path={path} fallbackTitle={`${c.name} in Dubai and the UAE | Lock Shield Cart`} fallbackText={c.intro} /></Pad></Fold></>}>
      <Panel id="intro" title="Top of the page"><Pad className="grid gap-4"><Field name="name" label="Name" defaultValue={c.name} required /><Field name="intro" label="Short text above the products" area defaultValue={c.intro} hint="One or two sentences: what it is and who needs it" /></Pad></Panel>
      <Panel id="content" title="Below the products"><Pad className="grid gap-5"><FormRich name="body" label="Longer text" value={c.bodyHtml} /><FormFaqs name="faqs" value={c.faqs} /></Pad></Panel></Two>
      <div className="savebar"><span className="mr-auto text-mut max-lg:hidden">Changes count only after you save.</span><button className="btn btn-red max-lg:flex-1">Save category</button></div></ActForm></>;
}
