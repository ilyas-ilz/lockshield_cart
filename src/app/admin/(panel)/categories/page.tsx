import { CategoriesAdmin } from "@/components/admin/categories-admin";
import { Top } from "@/components/admin/ui";
import { imageUrl } from "@/core/media-url";
import { categories, categoryPhotos, products } from "@/server/repos/catalog";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Categories" };
export default async function Categories({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("catalogue");
  const [l, photos, directRows, sp, visibleProducts] = await Promise.all([
    categories().find({}, { projection: { bodyHtml: 0 } }).sort({ path: 1 }).toArray(),
    categoryPhotos(),
    /* Direct counts only; c.count already includes subcategories (refreshCounts). */
    products().aggregate<{ _id: number; n: number }>([{ $match: { hidden: false } }, { $unwind: "$categoryIds" }, { $group: { _id: "$categoryIds", n: { $sum: 1 } } }]).toArray(),
    searchParams,
    /* Distinct visible products, each once. Summing root c.count double-counts a
       product placed in two top-level trees, and c.count excludes hidden products
       while the Products page total includes them — hence 2,080 vs 2,079. */
    products().countDocuments({ hidden: false }),
  ]);
  const direct = new Map(directRows.map((r) => [r._id, r.n]));
  const rows = l.map((c) => ({ id: c._id, name: c.name, path: c.path, parentId: c.parentId, count: c.count, direct: direct.get(c._id) ?? 0, intro: !!c.intro?.trim(), answers: c.faqs.length, img: (c.imageKey ?? photos[c.path]) ? imageUrl((c.imageKey ?? photos[c.path])!, 320) : null }));
  return <><Top title="Categories" sub="How products are grouped in the shop. Open one to change its name, picture and text." /><CategoriesAdmin rows={rows} visibleProducts={visibleProducts} highlight={Number(sp.created) || undefined} /></>;
}
