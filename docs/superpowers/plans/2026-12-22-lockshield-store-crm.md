# Lock Shield Store and CRM Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the WordPress site with a fast Next.js store, admin and WhatsApp CRM without losing any indexed URL.

**Architecture:** One Next.js app on Vercel. Public pages are server-rendered and cached, then refreshed by tag when staff edit content. MongoDB holds all data behind repository modules; R2 holds images and files.

**Tech Stack:** Next.js 16.5, React 19.3, TypeScript 5, Tailwind 4, lucide-react 1.x, MongoDB driver 7, Better Auth 1.7, Zod 4, Vitest 5, Playwright 1.66.

**Spec:** [design](../specs/2026-12-22-lockshield-store-crm-design.md)

## How to read this plan

Four phases, each ending in something you can open and check. Tasks list exact files, the functions other tasks rely on, and the checks that must pass. Task 2 contains complete code that has already been run. Interface code is written during its task, so it can follow the approved visual design.

## Global Constraints

- `mongodb` stays on version 7. Version 8 needs Node 22.24 or newer, and Better Auth 1.7 accepts only 6 or 7.
- `trailingSlash: true`. Existing public paths do not change.
- Money is integer fils. `null` means "price on request" and is never shown as 0.
- Phones are stored in E.164 format.
- No page-level `loading.tsx` under `app/(store)`.
- Database access only in `src/server/repos/*`. Pages and components never import the driver.
- Every admin action calls `requireRole()` on the server before doing anything else.
- Never invent ratings, reviews, certifications, stock counts or discounts.
- No secrets in the repository. `.env.example` holds names only.
- Each task: failing test, implementation, passing test, commit.

## File map

```text
src/app/(store)/        public pages
src/app/admin/          staff pages, not indexed
src/app/api/            auth, webhook, cron, upload signing
src/core/               pure logic with no database or network
src/server/db.ts        Mongo client
src/server/repos/       one repository per collection group
src/server/actions/     validated server actions
src/server/seo/         metadata, JSON-LD, sitemap builders
src/server/whatsapp/    Meta client and webhook handling
src/components/         ui/, store/, admin/
scripts/import/         WordPress import
scripts/verify/         URL parity and SEO checks
tests/                  unit/, integration/, e2e/
```

---

# Phase 0: Access (owner)

- [ ] Answer the open questions in section 13 of the spec.
- [ ] Create or share Vercel, MongoDB Atlas and Cloudflare accounts. Enter keys in the Vercel dashboard yourself; never send them in chat.
- [ ] Give access to Search Console, Google Business Profile and WordPress admin.
- [ ] Start Meta business verification and ask Meta or a provider whether coexistence works for your UAE number.

Phase 1 can start before these are ready.

---

# Phase 1: Store, import and SEO

### Task 1: Project base

**Files:** Create `package.json`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `.gitignore`, `src/env.ts`, `src/server/db.ts`, `tests/integration/setup.ts`, `.github/workflows/ci.yml`

**Produces:** `getDb(): Promise<Db>`, `getClient(): Promise<MongoClient>`, `env` (validated by Zod)

- [ ] Run `git init`, then scaffold with `next@16.5.3 react@19.3.1 react-dom@19.3.1 mongodb@7 better-auth@1.7.31 lucide-react@1.95.0 zod@4.6.7 typescript@5`.
- [ ] Set `trailingSlash: true` and region `bom1`.
- [ ] Create one shared `MongoClient` and pass it to Vercel's `attachDatabasePool`.
- [ ] Use `mongodb-memory-server` as a single-node replica set, so transactions work in tests. Cache its download in CI (about 880 MB).
- [ ] Check: `npm run build`, `npm run typecheck` and `npm test` pass on Windows and in CI. A missing variable stops startup with its name.

### Task 2: Core business rules

**Files:** Create the six modules below in `src/core/` and `tests/unit/core.test.ts`

**Produces:** `toE164`, `orderTotals`, `applyMessage`, `canReplyFreely`, `validMetaSignature`, `searchTerms`, `searchFilter`, `toProduct`

This code passed 23 checks on 22 December 2026, including conversion of all 2,079 live products.

- [ ] Install `sanitize-html he` and their type packages.
- [ ] Add the test file. Run `npx vitest run tests/unit/core.test.ts`; expect failure because the modules are missing.
- [ ] Add the modules, run again and expect 23 passing.

`src/core/phone.ts`

```ts
/** Returns E.164 (+9715…) or null. Bare local numbers are treated as UAE. */
export function toE164(input: string): string | null {
  let d = input.trim().replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "971" + d.slice(1);
  else if (/^5\d{8}$/.test(d)) d = "971" + d;
  if (d.startsWith("9710")) d = "971" + d.slice(4);
  if (d.startsWith("971")) return /^971(5\d{8}|[2-9]\d{7})$/.test(d) ? "+" + d : null;
  return /^[1-9]\d{7,14}$/.test(d) ? "+" + d : null;
}
```

`src/core/totals.ts`

```ts
export type CartLine = { productId: number; qty: number; unitFils: number | null };
export type PriceRules = { vatBps: number; pricesIncludeVat: boolean; freeDeliveryFromFils: number; deliveryFils: number };
/** All money is integer fils. Lines without a price are quoted later and never counted as zero. */
export function orderTotals(lines: CartLine[], r: PriceRules) {
  const priced = lines.filter((l) => l.unitFils !== null);
  const needsQuote = priced.length !== lines.length;
  const goods = priced.reduce((s, l) => s + l.unitFils! * l.qty, 0);
  const delivery = needsQuote ? null : goods >= r.freeDeliveryFromFils ? 0 : r.deliveryFils;
  const base = goods + (delivery ?? 0);
  const vat = r.pricesIncludeVat ? Math.round((base * r.vatBps) / (10000 + r.vatBps)) : Math.round((base * r.vatBps) / 10000);
  return { goodsFils: goods, deliveryFils: delivery, vatFils: vat, totalFils: r.pricesIncludeVat ? base : base + vat, needsQuote };
}
```

`src/core/conversation.ts`

```ts
export type ConversationState = { lastInboundAt: Date | null; lastOutboundAt: Date | null; waitingSince: Date | null };
export type MessageEvent = { direction: "in" | "out"; at: Date };
const DAY = 86_400_000;
const later = (a: Date | null, b: Date) => (a && a > b ? a : b);
/** Safe for late or repeated webhook events: the result never depends on arrival order going backwards in time. */
export function applyMessage(s: ConversationState, m: MessageEvent): ConversationState {
  if (m.direction === "out") {
    const lastOutboundAt = later(s.lastOutboundAt, m.at);
    const answered = !s.lastInboundAt || lastOutboundAt >= s.lastInboundAt;
    return { ...s, lastOutboundAt, waitingSince: answered ? null : s.waitingSince };
  }
  const lastInboundAt = later(s.lastInboundAt, m.at);
  if (s.lastOutboundAt && m.at <= s.lastOutboundAt) return { ...s, lastInboundAt };
  const waitingSince = s.waitingSince && s.waitingSince < m.at ? s.waitingSince : m.at;
  return { ...s, lastInboundAt, waitingSince };
}
/** Free-form replies are allowed only within 24 hours of the customer's last message. */
export const canReplyFreely = (s: ConversationState, now: Date) => !!s.lastInboundAt && now.getTime() - s.lastInboundAt.getTime() < DAY;
```

`src/core/signature.ts`

```ts
import { createHmac, timingSafeEqual } from "node:crypto";
/** Checks Meta's X-Hub-Signature-256 against the raw request body. */
export function validMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const want = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}
```

`src/core/search-terms.ts`

```ts
const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function queryWords(q: string): string[] { return [...new Set(fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean))].slice(0, 8); }
export function searchTerms(...fields: (string | null | undefined)[]): string[] {
  const out = new Set<string>();
  for (const f of fields) { if (!f) continue;
    for (const chunk of fold(f).split(/\s+/)) {
      const joined = chunk.replace(/[^\p{L}\p{N}]+/gu, "");
      for (const w of [joined, ...queryWords(chunk)]) { if (!w) continue; out.add(w);
        for (const m of w.matchAll(/(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/gu)) out.add(w.slice(m.index)); }
    } }
  return [...out];
}
export function searchFilter(q: string) { const w = queryWords(q); return w.length ? { $and: w.map((x) => ({ terms: { $regex: "^" + x } })) } : {}; }
```

`src/core/import-product.ts`

```ts
import sanitizeHtml from "sanitize-html";
import { decode } from "he";
import { searchTerms } from "./search-terms";
export type WooProduct = { id: number; name: string; permalink: string; sku: string; description: string; short_description: string; prices: { price: string; regular_price: string }; images: { src: string; alt: string }[]; categories: { id: number; name: string }[]; brands?: { id: number; name: string }[]; is_in_stock: boolean };
const clean = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: ["p", "h2", "h3", "ul", "ol", "li", "strong", "em", "b", "br", "sup", "sub", "dl", "dt", "dd", "table", "thead", "tbody", "tr", "th", "td", "a"],
    allowedAttributes: { a: ["href"] }, allowedSchemes: ["https", "mailto", "tel"],
  }).replace(/(?:<p>(?:\s|&nbsp;|\u00a0)*<\/p>)/g, "").trim();
export function toProduct(w: WooProduct, knownBrands: string[]) {
  const name = decode(w.name).replace(/\s+/g, " ").trim();
  const guess = [...knownBrands].sort((a, b) => b.length - a.length).find((b) => name.toLowerCase().startsWith(b.toLowerCase() + " ")) ?? null;
  const listed = w.brands?.[0] ? decode(w.brands[0].name) : null;
  const fils = Number(w.prices.price), regular = Number(w.prices.regular_price);
  return {
    _id: w.id, slug: decodeURIComponent(new URL(w.permalink).pathname.split("/")[2]!), name, sku: w.sku.trim() || null,
    brand: listed ?? guess, brandGuessed: !listed && !!guess,
    priceFils: fils > 0 ? fils : null, wasFils: fils > 0 && regular > fils ? regular : null, inStock: w.is_in_stock,
    descriptionHtml: clean(w.description), summaryHtml: clean(w.short_description),
    categoryIds: w.categories.map((c) => c.id), sourceImages: w.images.map((i) => ({ src: i.src, alt: i.alt || name })),
    terms: searchTerms(name, w.sku, listed ?? guess),
  };
}
```

`tests/unit/core.test.ts` (change `../src/` to `../../src/core/`, and point `../site/` at the saved export in `tests/fixtures/woo/`)

```ts
import { readFileSync } from "node:fs"; import { createHmac } from "node:crypto"; import { describe, expect, it } from "vitest";
import { toE164 } from "../src/phone"; import { orderTotals } from "../src/totals"; import { applyMessage, canReplyFreely, type ConversationState } from "../src/conversation"; import { validMetaSignature } from "../src/signature"; import { searchTerms, searchFilter } from "../src/search-terms"; import { toProduct } from "../src/import-product";
describe("phone", () => { it.each([["054 581 5314", "+971545815314"], ["+971 54 581 5314", "+971545815314"], ["00971545815314", "+971545815314"], ["545815314", "+971545815314"], ["+971 (0)4 570 3455", "+97145703455"], ["+44 20 7946 0958", "+442079460958"], ["05458", null], ["abc", null]])("%s", (a, b) => expect(toE164(a)).toBe(b)); });
describe("totals", () => {
  const r = { vatBps: 500, pricesIncludeVat: false, freeDeliveryFromFils: 100000, deliveryFils: 3000 };
  it("adds delivery and VAT", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: 60925 }], r)).toEqual({ goodsFils: 60925, deliveryFils: 3000, vatFils: 3196, totalFils: 67121, needsQuote: false }));
  it("is free from AED 1000", () => expect(orderTotals([{ productId: 1, qty: 2, unitFils: 50000 }], r).deliveryFils).toBe(0));
  it("extracts included VAT", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: 105000 }], { ...r, pricesIncludeVat: true })).toMatchObject({ vatFils: 5000, totalFils: 105000 }));
  it("flags unpriced lines", () => expect(orderTotals([{ productId: 1, qty: 1, unitFils: null }], r)).toMatchObject({ needsQuote: true, deliveryFils: null }));
});
describe("conversation", () => {
  const t = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m)); const e: ConversationState = { lastInboundAt: null, lastOutboundAt: null, waitingSince: null };
  it("waits from the first unanswered message", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(1) }), { direction: "in", at: t(9) }).waitingSince).toEqual(t(1)));
  it("clears on reply", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(1) }), { direction: "out", at: t(2) }).waitingSince).toBeNull());
  it("ignores a late, already answered message", () => expect(applyMessage(applyMessage(e, { direction: "out", at: t(5) }), { direction: "in", at: t(3) }).waitingSince).toBeNull());
  it("keeps waiting when a late older reply arrives", () => expect(applyMessage(applyMessage(e, { direction: "in", at: t(5) }), { direction: "out", at: t(3) }).waitingSince).toEqual(t(5)));
  it("closes the window at 24 hours", () => { const s = applyMessage(e, { direction: "in", at: t(0) }); expect(canReplyFreely(s, t(1439))).toBe(true); expect(canReplyFreely(s, t(1440))).toBe(false); });
});
describe("signature", () => { const h = "sha256=" + createHmac("sha256", "k").update("{}").digest("hex"); it("accepts valid only", () => { expect(validMetaSignature("{}", h, "k")).toBe(true); expect(validMetaSignature("{ }", h, "k")).toBe(false); expect(validMetaSignature("{}", null, "k")).toBe(false); expect(validMetaSignature("{}", "sha256=zz", "k")).toBe(false); }); });
describe("search", () => { it("indexes inside part numbers", () => expect(searchTerms("Long KPH65Ah-12N")).toEqual(expect.arrayContaining(["long", "kph65ah", "65ah", "kph65ah12n"]))); it("drops regex characters", () => expect(searchFilter("a.*(")).toEqual({ $and: [{ terms: { $regex: "^a" } }] })); });
describe("real catalogue", () => {
  const all = Array.from({ length: 21 }, (_, i) => JSON.parse(readFileSync(`../site/p${i + 1}.json`, "utf8"))).flat(); const brands = [...new Set(all.flatMap((x: any) => (x.brands ?? []).map((b: any) => b.name)))] as string[]; const out = all.map((x: any) => toProduct(x, brands));
  it("converts every product cleanly", () => { expect(out).toHaveLength(2079); expect(new Set(out.map((p) => p.slug)).size).toBe(2079); expect(out.filter((p) => p.priceFils === null)).toHaveLength(349); expect(out.filter((p) => /citation|<span|<div|<script|style=/.test(p.descriptionHtml))).toHaveLength(0); expect(out.filter((p) => /&#?\w+;/.test(p.name))).toHaveLength(0); });
  it("never empties a description", () => expect(out.filter((p) => p.descriptionHtml.replace(/<[^>]+>/g, "").trim().length < 20).map((p) => p.slug)).toEqual([]));
  it("reports", () => console.log("guessed brands", out.filter((p) => p.brandGuessed).length, "still none", out.filter((p) => !p.brand).length));
});
```

### Task 3: Database schema and repositories

**Files:** Create `src/server/schema.ts`, `src/server/indexes.ts`, `src/server/repos/{catalog,content,redirects,settings}.ts`, `tests/integration/catalog.test.ts`

**Produces:**
```ts
getProduct(slug: string): Promise<Product | null>
listProducts(f: { q?: string; categoryId?: number; brandSlug?: string; tagSlug?: string; page: number }): Promise<{ items: ProductCard[]; total: number; pages: number }>
getCategoryByPath(path: string[]): Promise<Category | null>
getCategoryTree(): Promise<CategoryNode[]>
findRedirect(path: string): Promise<{ to: string; status: 301 | 410 } | null>
getSettings(): Promise<Settings>
```

- [ ] Indexes: unique `slug`; unique `sku` only when present; `terms`; `categoryIds + sort`; `brandSlug + sort`; unique redirect `from`.
- [ ] A category includes products from its child categories. Page size is 24.
- [ ] Test: page 2 never repeats page 1; `65ah` finds KPH65Ah; `a.*(` causes no error; a page past the end returns no items.
- [ ] Test with `explain()` that category, brand and search queries use an index.

### Task 4: Import products and images

**Files:** Create `scripts/import/{fetch-woo,products,images,report}.ts`, `src/server/r2.ts`, `tests/integration/import.test.ts`

**Consumes:** `toProduct` · **Produces:** `putObject(key, body, type)`, `signedUpload(key, type, maxBytes)`, `imageUrl(key, width)`

- [ ] Save the raw public export first, so import can be repeated without calling the live site.
- [ ] Insert or update by WooCommerce ID. A second run changes nothing.
- [ ] Never overwrite fields staff have edited since the last import.
- [ ] Resize each image to 320, 640 and 1200 px WebP, without enlarging small ones. Name files by content hash.
- [ ] Write `import-report.csv`: missing images, guessed brands, no price, no SKU, no category, duplicate names.
- [ ] Check: 2,079 products, 73 categories, 108 brands, 349 without price. Every image opens from R2.

### Task 5: Import pages, articles, services and tags

**Files:** Create `scripts/import/{content,redirects}.ts`, `tests/integration/content-import.test.ts`

- [ ] Import 72 articles, 13 services and the current pages, keeping slugs and dates.
- [ ] Convert content to clean HTML and move its images to R2. Rewrite internal links to final URLs.
- [ ] Create tag rules from spec section 8, and mark overlapping articles for review rather than merging automatically.
- [ ] Check: no imported page contains `wp-content`, shortcodes or empty headings.

### Task 6: Visual design and shared layout

**Files:** Create `src/app/globals.css`, `src/app/(store)/layout.tsx`, `src/components/ui/*`, `src/components/store/{header,footer,search-box,category-menu,product-card,pagination,skeleton}.tsx`

**Produces:** `<ProductCard>`, `<Pagination basePath page pages>`, `<ProductGridSkeleton>`

- [ ] Follow the approved mock-ups: https://claude.ai/artifact/31mndimG56x5o63YBXAVYS
- [ ] Build the header with large search, categories, cart and WhatsApp.
- [ ] Shimmer follows the exact shape of the final card, stops for reduced-motion users, and appears on client navigation only.
- [ ] Check at 360, 768 and 1440 px: no sideways scrolling, visible focus, and every action works by keyboard.

### Task 7: Product page

**Files:** Create `src/app/(store)/product/[slug]/page.tsx`, `src/components/store/{gallery,buy-box,related}.tsx`, `tests/e2e/product.spec.ts`

- [ ] Show name, brand, SKU, price or "Price on request", stock, description, delivery, warranty and related items.
- [ ] Priced products lead with "Add to cart". Unpriced products lead with "Get quote".
- [ ] Cache with the tag `product:{slug}`.
- [ ] Check: a missing product returns 404; a price edit appears on the next load; full text is present with JavaScript off.

### Task 8: Category, brand and tag pages

**Files:** Create `src/app/(store)/product-category/[...path]/page.tsx`, `src/app/(store)/brand/[...path]/page.tsx`, `src/app/(store)/product-tag/[...path]/page.tsx`, `src/core/page-path.ts`, `tests/unit/page-path.test.ts`

**Produces:** `parsePagePath(path: string[]): { base: string[]; page: number } | null`

- [ ] Accept `/page/{n}/` for n of 2 or more. Redirect `/page/1/` to the base URL. Return 404 past the end.
- [ ] Each page number has its own canonical and title.
- [ ] Show an intro, subcategories, products, buying guidance and FAQs.
- [ ] Check: all 73 category and 108 brand URLs return 200, and the second load comes from cache.

### Task 9: Shop search and filters

**Files:** Create `src/app/(store)/shop/page.tsx`, `src/components/store/filters.tsx`, `src/app/api/suggest/route.ts`, `tests/e2e/search.spec.ts`

- [ ] Filter by category, brand, price and stock. The URL holds all filters, so results can be shared.
- [ ] Any filter or search adds `noindex, follow`. Plain `/shop/` stays indexable.
- [ ] No results shows a quote form filled with the search text, and logs the term.
- [ ] Check: Back restores results, and suggestions work by keyboard.

### Task 10: Home page

**Files:** Create `src/app/(store)/page.tsx`, `src/components/store/home/*`

- [ ] Render the page from its saved sections (Task 28a). Seed the approved design as the first published version.
- [ ] Include one H1, search, category strip, featured products, brands, bulk or BOQ enquiry, services, guides and FAQs.
- [ ] Use only claims already made by the business: delivery over AED 1,000, 1-year warranty and genuine products.
- [ ] Small motion: sections ease in on scroll, hero photos drift slightly, tiles and buttons react to press, the cart count bounces on add. Transform and opacity only, off for reduced-motion users, and content stays visible without JavaScript.
- [ ] Check: the main image loads first, and no layout jump occurs.

### Task 11: Services, articles and company pages

**Files:** Create `src/app/(store)/services/[[...path]]/page.tsx`, `src/app/(store)/[slug]/page.tsx`, `src/app/(store)/{about-us,contact,blog}/page.tsx`

- [ ] Services have an enquiry form. Articles show date, author and related products.
- [ ] Contact shows the address, map link, both phone numbers and opening hours.
- [ ] Check: unknown root slugs return 404.

### Task 12: SEO layer

**Files:** Create `src/server/seo/{metadata,jsonld}.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/app/llms.txt/route.ts`, `src/proxy.ts`, `tests/unit/jsonld.test.ts`

**Produces:** `pageMetadata(input)`, `productJsonLd(p)`, `breadcrumbJsonLd(items)`, `articleJsonLd(a)`, `organizationJsonLd(s)`

- [ ] Leave `offers` out when `priceFils` is `null`. Escape `<` in all JSON-LD.
- [ ] Split sitemaps by type and list only indexable pages.
- [ ] `proxy.ts` applies redirects in one hop. Keep `/sitemap_index.xml` working.
- [ ] Block indexing on every host except the live domain.

### Task 13: URL parity gate

**Files:** Create `scripts/verify/{urls,seo}.ts`, `tests/fixtures/legacy-urls.txt`

- [ ] Save every URL from the 13 current sitemaps, plus Search Console URLs when access is available.
- [ ] Fail on 404, 5xx, redirect chains, redirects to the home page, missing or repeated titles, more or fewer than one H1, a wrong canonical, or invalid JSON-LD.
- [ ] Old author, shipping-class and account URLs follow an explicit list.
- [ ] **Phase 1 is done when** the script reports zero unexplained failures and the owner has approved the preview.

---

# Phase 2: Orders, leads and admin

### Task 14: Staff login and roles

**Files:** Create `src/server/auth.ts`, `src/app/api/auth/[...all]/route.ts`, `src/server/require-role.ts`, `src/app/admin/login/page.tsx`, `scripts/create-admin.ts`, `tests/integration/roles.test.ts`

**Produces:** `requireRole(...roles: ("admin" | "hr" | "sales" | "orders" | "accounts" | "catalogue")[]): Promise<Staff>`, `audit(staff, action, target, change)`

- [ ] Public sign-up is off. An admin creates staff, a person can hold several roles, and disabling someone ends their sessions.
- [ ] Test every action as each role and signed out. Wrong roles are refused by the server, not only hidden.

### Task 15: Cart and WhatsApp checkout

**Files:** Create `src/server/repos/{carts,orders,customers}.ts`, `src/server/actions/checkout.ts`, `src/core/order-message.ts`, `src/app/(store)/{cart,checkout}/page.tsx`, `src/app/(store)/order/[token]/page.tsx`, `tests/integration/checkout.test.ts`

**Consumes:** `toE164`, `orderTotals`
**Produces:** `placeOrder(input): Promise<{ orderNo: string; token: string; whatsappUrl: string }>`

- [ ] In one transaction: read current prices, take the next `LSC-2026-00001` number, save the order, update the customer, create the lead and close the cart.
- [ ] The browser never decides a price. If a price changed, show it before saving.
- [ ] A repeated submit returns the same order. The order page uses a random token, not the order number.
- [ ] Keep the WhatsApp message short enough for long carts by listing the first 15 items and a link.
- [ ] Test: 50 orders at once get 50 different numbers; a changed browser price is ignored; the order survives when WhatsApp never opens.

### Task 16: Lead capture

**Files:** Create `src/server/repos/leads.ts`, `src/server/actions/leads.ts`, `src/core/attribution.ts`, `src/app/(store)/request-a-quote/page.tsx`, `src/app/api/upload/route.ts`, `src/app/api/click/route.ts`, `tests/integration/leads.test.ts`

**Produces:** `createLead(input): Promise<{ leadId: string }>`

- [ ] Sources: quote, BOQ, service, contact, product and checkout. Save page, referrer and campaign tags.
- [ ] BOQ accepts PDF, Excel, CSV and images up to 15 MB, uploaded directly to private R2 storage.
- [ ] Turnstile and rate limits protect forms. A Turnstile outage must not lose a lead; mark it unverified.
- [ ] Test: two enquiries from one phone create one customer with two entries.

### Task 17: Admin shell and dashboard

**Files:** Create `src/app/admin/(panel)/layout.tsx`, `src/app/admin/(panel)/page.tsx`, `src/components/admin/{data-table,filters,empty-state}.tsx`

- [ ] Tables use server pagination, URL filters and shimmer skeletons. The layout works on a phone.
- [ ] Dashboard numbers link to the exact list behind them.

### Task 18: CRM

**Files:** Create `src/app/admin/(panel)/{leads,customers}/**`, `src/server/repos/activities.ts`, `src/server/actions/crm.ts`, `tests/integration/crm.test.ts`

- [ ] Pipeline as board and table. Lost requires a reason.
- [ ] Assign staff, add notes, set follow-ups, and mark "Replied" by hand until WhatsApp is connected.
- [ ] Customer page shows one timeline. Merging duplicates keeps all history.

### Task 19: Lead desk and assignment

**Files:** Create `src/app/admin/(panel)/lead-desk/page.tsx`, `src/core/assignment.ts`, `src/server/actions/assign.ts`, `tests/unit/assignment.test.ts`, `tests/integration/assign.test.ts`

**Produces:** `shareFairly(leads: string[], staff: { id: string; open: number }[]): Record<string, string>`, `assignLead(leadId, staffId)`

- [ ] Every new lead arrives unassigned and alerts HR.
- [ ] Assign one lead, or share all by open workload. Staff who are off are skipped.
- [ ] Return a lead to the desk when nobody replies within the set time, and record why.
- [ ] Test: two HR users assigning the same lead at once gives one owner and one clear message.

### Task 20: Team performance

**Files:** Create `src/app/admin/(panel)/team/page.tsx`, `src/server/repos/performance.ts`, `tests/integration/performance.test.ts`

- [ ] Show leads by stage, wins, typical reply time (median), waiting chats, and open and overdue tasks per person.
- [ ] Totals must equal the leads list for the same dates. Test with reassigned leads.
- [ ] Only Admin and HR can open it.

### Task 21: Staff tasks

**Files:** Create `src/app/admin/(panel)/tasks/**`, `src/server/repos/tasks.ts`, `src/server/actions/tasks.ts`, `tests/integration/tasks.test.ts`

**Produces:** `createTask({ title, assigneeId, dueAt, link? })`, `moveTask(id, status)`

- [ ] Anyone can assign to anyone. States: To do, Doing, Waiting on someone, Done.
- [ ] Link a task to a lead, order, invoice or product, and show it there too.
- [ ] Alert the person when a task is given and when it is due. Keep comments and history.
- [ ] A linked task never gives access to a record the person's role cannot open.

### Task 22: Order management

**Files:** Create `src/app/admin/(panel)/orders/**`, `src/core/order-status.ts`, `tests/unit/order-status.test.ts`

**Produces:** `canMove(from: OrderStatus, to: OrderStatus): boolean`

- [ ] Allow only valid status moves. Staff can edit lines until the order is confirmed.
- [ ] Record payment method and amount by hand. Provide a print view and CSV export.
- [ ] Two staff editing the same order get a clear conflict message instead of a silent overwrite.

### Task 23: Catalogue management

**Files:** Create `src/app/admin/(panel)/{products,categories,brands}/**`, `src/server/actions/catalog.ts`, `src/core/price-csv.ts`, `tests/integration/catalog-admin.test.ts`

- [ ] Edit text, price, stock, images, categories and SEO fields, with a search preview.
- [ ] Worklists show missing price, SKU, brand or image.
- [ ] CSV price update shows changes before saving and reports bad rows.
- [ ] Changing a slug creates a redirect. Saving refreshes the product, its lists and its sitemap.

### Task 24: Quotations

**Files:** Create `src/server/repos/quotes.ts`, `src/server/pdf/quote.tsx`, `src/app/admin/(panel)/quotes/**`, `tests/integration/quotes.test.ts`

- [ ] Create from a lead, order or blank. Each revision keeps the earlier PDF.
- [ ] PDF shows company details, TRN, items, VAT, total, validity and terms. It stays disabled until the TRN is set.
- [ ] Test: PDF totals equal `orderTotals`, and converting twice creates one order.

### Task 25: Tax invoices and payments

**Files:** Create `src/core/invoice.ts`, `src/server/repos/invoices.ts`, `src/server/actions/invoices.ts`, `src/app/admin/(panel)/invoices/**`, `tests/unit/invoice.test.ts`, `tests/integration/invoices.test.ts`

**Produces:** `invoiceProblems(draft): string[]` (empty means ready), `invoiceTotals(lines): { netFils; vatFils; totalFils }`

- [ ] Fill from an order or quotation. Show VAT on every line and totals in AED.
- [ ] Block issuing while a required field is missing, and name the field.
- [ ] Record part payments. Show unpaid, overdue and paid.
- [ ] Issued invoices are locked. Corrections create a credit note.
- [ ] Have the owner's accountant approve a sample before real use.

### Task 26: Zoho Books connection

**Files:** Create `src/server/zoho/{client,sync}.ts`, `src/app/api/zoho/callback/route.ts`, `tests/integration/zoho.test.ts`

- [ ] Read the current UAE API documentation first: contacts, invoices, payments, PDF and e-invoice status. These endpoints are not yet verified.
- [ ] Issue through Zoho, then save its number, PDF and status. Keep the connection key encrypted.
- [ ] A repeated or timed-out request must never create a second invoice. Look up by our order number before trying again.
- [ ] Stay below 100 requests a minute. Show failures to Accounts with a retry button.
- [ ] Test in a Zoho test organisation. **Stop for owner approval before connecting the real one.**

### Task 27: Reminders and abandoned carts

**Files:** Create `src/app/api/cron/reminders/route.ts`, `src/app/admin/(panel)/carts/page.tsx`, `vercel.json`, `tests/integration/reminders.test.ts`

- [ ] Every 15 minutes, flag overdue follow-ups and carts idle for 2 hours that include a phone number.
- [ ] Require the cron secret. Running twice creates no duplicate reminder.
- [ ] Staff contact the customer; nothing is sent automatically.

### Task 28: Content, settings and staff

**Files:** Create `src/app/admin/(panel)/{articles,services,banners,redirects,settings,staff,audit}/**`, `src/server/actions/{content,settings,staff}.ts`

- [ ] Article editor supports drafts, preview, FAQs and SEO fields. Saved HTML is sanitised again.
- [ ] Redirect editor refuses loops and chains.
- [ ] Only admins can change VAT, delivery, phones and staff.
- [ ] **Phase 2 is done when** a visitor's order appears in admin, is assigned by HR, becomes a quote, then an order, is delivered and gets a draft invoice, all in one automated browser test.

### Task 28a: Page editor

**Files:** Create `src/core/sections.ts`, `src/components/sections/*`, `src/server/repos/pages.ts`, `src/server/actions/pages.ts`, `src/app/admin/(panel)/pages/**`, `src/app/(store)/preview/[slug]/page.tsx`, `tests/unit/sections.test.ts`, `tests/integration/pages.test.ts`

**Produces:** `SECTIONS` (type, label, fields, schema, defaults), `parseSections(input)`, `getPublishedPage(slug)`, `saveDraft(slug, version, sections)`, `publishPage(slug, version)`, `restoreVersion(slug, versionId)`

- [ ] One registry defines each section once; the store renders from it and the editor builds its form from it.
- [ ] Reject unknown types, unsafe links and unsafe HTML on the server.
- [ ] A draft never appears to customers. Two people editing the same page get a conflict message.
- [ ] Publishing refreshes the page at once and keeps the last 20 versions.
- [ ] Test: add, edit, hide, reorder, publish and restore; a role without access is refused.

---

# Phase 3: WhatsApp inbox

### Task 29: Receive messages

**Files:** Create `src/app/api/whatsapp/webhook/route.ts`, `src/server/whatsapp/ingest.ts`, `src/server/repos/conversations.ts`, `tests/integration/webhook.test.ts`

**Consumes:** `validMetaSignature`, `applyMessage`, `toE164`

- [ ] Verify the signature on the raw body, store the event, answer quickly, then process it.
- [ ] Handle customer messages, delivery updates and `smb_message_echoes` for replies sent from the phone app.
- [ ] Match customers by phone, and link a message containing an `LSC-` number to its order.
- [ ] Save media to private R2 storage.
- [ ] Test: repeated and out-of-order events, a bad signature, and an unknown message type.

### Task 30: Inbox

**Files:** Create `src/app/admin/(panel)/inbox/**`, `src/components/admin/inbox/*`, `tests/e2e/inbox.spec.ts`

- [ ] Filters: Not replied (longest wait first), Mine, Unassigned and All.
- [ ] Show the conversation beside customer details, orders and quotes. Refresh every 10 seconds while visible.
- [ ] "No reply needed" clears a chat and records who did it.

### Task 31: Send messages

**Files:** Create `src/server/whatsapp/client.ts`, `src/server/actions/messages.ts`, `tests/integration/send.test.ts`

- [ ] Save as "sending" before calling Meta. Show sent, delivered, read or failed.
- [ ] Outside 24 hours, offer approved templates only. Never retry automatically after an unclear result, to avoid double messages.
- [ ] Send quotation PDFs and order updates from their own pages.

### Task 32: Connect the real number

- [ ] Test everything with Meta's test number first.
- [ ] Confirm UAE coexistence, message rates and linked-device effects. **Stop for owner approval before touching the live number.**
- [ ] Set the webhook address straight after connecting. One provider reports that history not collected within 7 days is lost.
- [ ] **Phase 3 is done when** a real message appears as waiting, and a reply from admin or the phone app clears it.

---

# Phase 4: Launch

### Task 33: Speed, accessibility and security

- [ ] Targets on a mobile test: main content within 2.5 s, layout shift under 0.1, input response under 200 ms.
- [ ] Automated accessibility checks on every page type, plus a manual keyboard pass.
- [ ] Review sign-in, uploads, webhook, role checks, security headers and dependencies. Fix all high-risk findings.

### Task 34: Full rehearsal

- [ ] Run unit and integration tests, browser tests in parallel groups, the URL gate and the SEO gate against staging.
- [ ] Restore a backup into a new database and check the counts.
- [ ] Staff complete a real working day on staging with test data.

### Task 35: Switch the domain

- [ ] Run a final import of new WordPress products, articles and orders.
- [ ] Record current DNS, including email records, which must not change.
- [ ] **Stop for owner approval**, then point the domain to Vercel.
- [ ] Run the URL gate on the live domain, place one test order and submit the sitemap.
- [ ] Keep WordPress available privately for 30 days. To roll back, restore the recorded DNS and export any new orders first.

### Task 36: First weeks

- [ ] Check 404s, indexing, clicks, lead sources and reply times daily for week one, then weekly.
- [ ] Merge overlapping articles using Search Console data.
- [ ] Improve the 20 most valuable category pages first, then the 116 products with short descriptions.
- [ ] Decide on Arabic, refill and AMC reminders, and one-click reorder.

---

## Coverage check

| Spec section | Tasks |
|---|---|
| 4 Store | 3, 6 to 11 |
| 5 Orders and leads | 2, 15, 16 |
| 6 Admin and CRM | 14, 17 to 24, 27, 28 |
| 6a Page editor | 28a |
| 7a Invoices | 25, 26 |
| 7 WhatsApp | 29 to 32 |
| 8 SEO | 5, 8, 11 to 13, 36 |
| 9 Data | 2 to 5 |
| 10 Security and reliability | 14 to 16, 29, 33, 34 |
| 11 Accounts | Phase 0 |

## Evidence

Checked on 22 December 2026 with a temporary app on Windows, Next.js 16.5.3 and a local MongoDB:

| Check | Result |
|---|---|
| Convert all live products | 2,079 of 2,079, all slugs unique |
| Open every product page | 2,079 returned 200 |
| Search speed inside MongoDB | 0 to 2 ms for 9 test searches |
| Missing product; page past the end | 404 |
| Price edit after cache refresh | New price on the next load |
| 50 simultaneous orders | 50 unique numbers |
| Listing without page-level skeleton | Products in normal HTML |

Not checked: speed on Vercel and Atlas, R2 uploads, Better Auth, and anything involving Meta. Tasks 1, 4, 14 and 32 cover them.
