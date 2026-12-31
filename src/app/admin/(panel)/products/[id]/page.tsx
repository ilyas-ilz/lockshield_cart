import { notFound } from "next/navigation";
import { ActForm } from "@/components/admin/act";
import { FormPictures, FormRich, FormSeo } from "@/components/admin/fields";
import { LinkedTasks } from "@/components/admin/linked-tasks";
import { PriceFields } from "@/components/admin/price-fields";
import { CategoryPicker } from "@/components/admin/category-picker";
import { ProductPreview } from "@/components/admin/product-preview";
import { StockFields } from "@/components/admin/stock-fields";
import { Chip, Fold, Pad, Panel, Top, Two } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { text } from "@/core/html";
import { editProduct } from "@/server/actions/content";
import { brands, categories, products } from "@/server/repos/catalog";
import { readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Product" };
export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await pageRole("catalogue"); const { id } = await params, isNew = id === "new", p = isNew ? null : await products().findOne({ _id: Number(id) || -1 }); if (!isNew && !p) notFound();
  const [cats, bs, shop] = await Promise.all([categories().find({}, { projection: { name: 1, path: 1, parentId: 1, count: 1 } }).sort({ path: 1 }).toArray(), brands().find({}, { projection: { name: 1 } }).sort({ name: 1 }).toArray(), readSettings()]), set = { defaultVatBps: shop.vatBps, defaultShowQty: shop.showStockQtyDefault ?? false, defaultLowAt: shop.defaultLowStockAt ?? 5 };
  return <><Top title={p?.name ?? "Add a product"} sub={p ? <Chip t={p.hidden ? "Hidden from customers" : "On the website"} k={p.hidden ? "n" : "g"} /> : "Customers see it as soon as you save."}>{p && !p.hidden && <a href={`/product/${p.slug}/`} target="_blank" rel="noopener" className="btn btn-soft">See it in the shop</a>}</Top>
    <ActForm key={p ? `${p._id}:${p.version}` : "new"} action={editProduct.bind(null, p?._id ?? null, p?.version ?? 0)}><Two side={<>
        <StockFields trackStock={p?.trackStock ?? false} stockQty={p?.stockQty ?? null} lowStockAt={p?.lowStockAt ?? null} showStockQty={p?.showStockQty ?? null} inStock={p?.inStock ?? true} defaultShowQty={set.defaultShowQty} defaultLowAt={set.defaultLowAt} />
        <Panel title="Photos"><Pad><FormPictures name="images" value={p?.images ?? []} /></Pad></Panel>
        <Panel title="Categories"><Pad><CategoryPicker cats={cats.map((c) => ({ id: c._id, name: c.name, path: c.path, parentId: c.parentId, count: c.count }))} selected={p?.categoryIds ?? []} /></Pad></Panel></>}>
      <Panel title="Product"><Pad className="grid gap-4"><Field name="name" label="Name" defaultValue={p?.name} required /><div className="grid gap-4 sm:grid-cols-2"><Field name="sku" label="Part number" optional defaultValue={p?.sku ?? ""} /><div className="flex flex-col gap-1.5"><label htmlFor="brand" className="text-[.9375rem] font-medium">Brand <span className="font-normal text-mut">(optional)</span></label><input id="brand" name="brand" list="brands" defaultValue={p?.brand ?? ""} autoComplete="off" className="input" /><datalist id="brands">{bs.map((b) => <option key={b._id} value={b.name} />)}</datalist>{p?.brandGuessed && <p className="text-sm text-warn">Guessed from the name. Saving confirms it.</p>}</div></div>
        <label className="flex min-h-11 items-center gap-2.5 font-medium"><input type="checkbox" name="live" defaultChecked={!p?.hidden} className="check" />Show it on the website</label></Pad></Panel>
      <PriceFields priceFils={p?.priceFils ?? null} wasFils={p?.wasFils ?? null} costFils={p?.costFils ?? null} marginBps={p?.marginBps ?? null} priceOverride={p?.priceOverride ?? false} vatBpsOverride={p?.vatBpsOverride ?? null} pricesIncludeVatOverride={p?.pricesIncludeVatOverride ?? null} defaultVatBps={shop.vatBps} defaultPricesIncludeVat={shop.pricesIncludeVat} defaultMarginBps={shop.defaultMarginBps ?? 2500} />
      <Panel title="Text"><Pad className="grid gap-5"><FormRich name="summary" label="Short text beside the photo" value={p?.summaryHtml ?? ""} /><FormRich name="description" label="Full description" value={p?.descriptionHtml ?? ""} tall /></Pad></Panel>
      <Fold title="Google and web address" now={p ? `/product/${p.slug}/` : "Made from the name"}><Pad className="!pt-3 grid gap-4"><FormSeo title={p?.seo.title ?? ""} description={p?.seo.description ?? ""} path={`/product/${p?.slug ?? "…"}`} fallbackTitle={`${p?.name ?? "Product name"} | Lock Shield Cart`} fallbackText={text(p?.summaryHtml || p?.descriptionHtml || "").slice(0, 200)} /><Field name="slug" label="Web address" optional={isNew} defaultValue={p?.slug} hint={isNew ? "Empty: made from the name" : "If you change it, the old address leads to the new one"} /></Pad></Fold></Two>
      <div className="savebar"><span className="mr-auto text-mut max-lg:hidden">{isNew ? "Nothing is saved yet." : "Changes count only after you save."}</span><ProductPreview cats={cats.map((c) => ({ id: c._id, name: c.name, path: c.path }))} slug={p?.slug ?? null} defaultVatIn={shop.pricesIncludeVat} {...set} /><button className="btn btn-red max-lg:flex-1">{isNew ? "Add product" : "Save product"}</button></div></ActForm>
    {p && <LinkedTasks type="product" id={String(p._id)} className="mt-3" />}</>;
}
