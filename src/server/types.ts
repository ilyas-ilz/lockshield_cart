export type Image = { key: string; alt: string; w: number; h: number };
export type Faq = { q: string; a: string };
export type Seo = { title?: string; description?: string };
export type Product = {
  _id: number; slug: string; name: string; sku: string | null; brand: string | null; brandSlug: string | null; brandGuessed: boolean;
  priceFils: number | null; wasFils: number | null; inStock: boolean; summaryHtml: string; descriptionHtml: string; categoryIds: number[];
  /* Staff-only pricing (admin + catalogue roles). costFils/marginBps/priceOverride must NEVER be
     sent to the storefront: every public query either projects named fields or excludes these.
     All optional, so products saved before this feature keep their priceFils untouched.
     vatBpsOverride/pricesIncludeVatOverride: null or missing means "use the shop default VAT". */
  costFils?: number | null; marginBps?: number | null; priceOverride?: boolean;
  vatBpsOverride?: number | null; pricesIncludeVatOverride?: boolean | null;
  /* Inventory. Optional/backward compatible: missing trackStock = legacy inStock checkbox.
     Tracked: stockQty is the truth, inStock is kept in sync (qty > 0) on every write.
     showStockQty null/missing = shop default; exact qty is never sent to customers when off. */
  trackStock?: boolean; stockQty?: number | null; lowStockAt?: number | null; showStockQty?: boolean | null;
  images: Image[]; sourceImages: { src: string; alt: string }[]; tagSlugs: string[]; terms: string[]; sort: number; hidden: boolean;
  seo: Seo; edited: string[]; version: number; updatedAt: Date;
};
/** Storefront card. Carries the EFFECTIVE VAT (override already resolved against shop defaults) and never any cost data. */
export type ProductCard = Pick<Product, "_id" | "slug" | "name" | "sku" | "brand" | "priceFils" | "wasFils" | "inStock"> & { image: Image | null; vatBps: number; pricesIncludeVat: boolean; stockLabel: string; stockState: "in" | "low" | "out"; maxQty: number | null };
/** One column of the compare table. Named public fields only, like ProductCard: no cost data, ever. */
export type CompareProduct = ProductCard & { category: string | null; categoryPath: string | null; specs: [string, string][] };
export type Category = { _id: number; slug: string; path: string; name: string; parentId: number; count: number; imageKey: string | null; intro: string; bodyHtml: string; faqs: Faq[]; seo: Seo; updatedAt: Date };
export type Brand = { _id: number; slug: string; path: string; name: string; count: number; seo: Seo; updatedAt: Date };
export type Tag = { _id: string; name: string; count: number; onlyProduct: string | null };
export type Article = { _id: string; title: string; excerpt: string; html: string; image: Image | null; date: Date; modified: Date; status: "draft" | "live"; seo: Seo; faqs: Faq[]; review: string | null };
export type Settings = {
  _id: "site"; companyName: string; legalName: string; trn: string; address: string; mapUrl: string; hours: string; email: string;
  whatsapp: string; phone2: string; office: string; vatBps: number; pricesIncludeVat: boolean; vatConfirmed: boolean;
  /* Default profit on cost for new costed products, basis points (2500 = 25%). Optional: settings
     saved before this feature have no field and read as 2500 (see readSettings/defaultSettings). */
  defaultMarginBps?: number;
  /* Stock display defaults for tracked products. Optional: old settings read as hide-qty, low at 5. */
  showStockQtyDefault?: boolean; defaultLowStockAt?: number;
  freeDeliveryFromFils: number; deliveryFils: number | null; bankDetails: string; replyMinutes: number; returnMinutes: number; autoShare: boolean;
  /* CRM-plus settings, optional for old settings docs. crmStages are extra display stages;
     the canonical New/Contacted/Quoted/Won/Lost stage still drives reports and sync. */
  crmStages?: string[]; contactFields?: { key: string; label: string; type: "text" | "number" | "date" | "select"; options?: string[] }[];
  announcement: string; productPoints: string[]; headerMenu: { label: string; href: string }[]; footerTitle: string; footerMenus: { title: string; links: { label: string; href: string }[] }[];
};
