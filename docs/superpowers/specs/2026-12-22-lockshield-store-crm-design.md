# Lock Shield Cart: store and CRM design

Date: 22 December 2026. Status: red, phone-first design; owner asked for the build to start. Page mock-ups: https://claude.ai/artifact/31mndimG56x5o63YBXAVYS

## 1. Goal

Replace the WordPress site at `www.lockshieldcart.com` with a fast Next.js store that ranks well, turns visitors into recorded leads and orders, and gives staff one place to manage customers, WhatsApp conversations and the catalogue.

Success means:

1. Every URL Google knows today still works, or redirects once to the right page.
2. Every order and enquiry made on the site is saved before WhatsApp opens.
3. Staff can see who is waiting for a reply and for how long.
4. Product, category and article text is in the server HTML, readable without JavaScript.

Rankings and lead volume cannot be guaranteed. The design removes technical obstacles and makes results measurable.

## 2. Decisions

| Topic | Decision | Reason |
|---|---|---|
| Framework | Next.js 16 App Router, TypeScript, Tailwind, Lucide icons | Owner's choice |
| Hosting | Vercel, function region Mumbai (`bom1`) | Vercel's published compute region list has no UAE region |
| Database | MongoDB Atlas only, in or near Mumbai | One database for everything. Measured under 3 ms per search on the real catalogue |
| Images and files | Cloudflare R2 | Owner's choice |
| Staff login | Better Auth with the MongoDB adapter; public sign-up off | Staff accounts are created by an owner |
| Payment | None online; confirmed on WhatsApp or by phone | Same as today |
| Invoices | Prepared in our admin, issued through Zoho Books | Zoho is on the UAE accredited provider list. Zoho's site offers UAE e-invoicing in Zoho Books, not in Zoho Invoice |
| WhatsApp | Official Meta Cloud API, connected in phase 3 | The only supported way to know who wrote and who was answered |

D1 is not used. A second database for listings would have to be kept in sync and would add nothing at this size.

## 3. What exists today (measured 22 December 2026)

| Item | Count |
|---|---|
| Products | 2,079 |
| Products without a price | 349 |
| Products without a SKU | 496 |
| Products without a brand | 522, of which at least 146 have the brand at the start of the name |
| Product categories / brands / product tags | 73 / 108 / 451 |
| Product tags used by only one product | 402 |
| Blog posts | 72 |
| Service pages | 13, plus the services index |
| Pages in the page sitemap | 32 |
| Product images | 2,098, averaging about 39 KB in a 39-image sample |

Homepage faults: no H1, meta description or canonical tag in the HTML, 109 script tags, 30 stylesheets and 105 images. Product descriptions contain leftover `citation-…` markup, which the import removes.

Several articles target nearly the same phrase (for example, four versions of "CO2 fire extinguisher supplier in UAE"). They compete with each other and need merging.

## 4. Store

### Pages and URLs

Existing paths stay the same, including the trailing slash.

| Page | URL | Rendering |
|---|---|---|
| Home | `/` | Cached, refreshed when content changes |
| Product | `/product/{slug}/` | Cached per product |
| Category | `/product-category/{path}/` and `…/page/{n}/` | Cached per page number |
| Brand | `/brand/{slug}/` and `…/page/{n}/` | Cached per page number |
| Search and filters | `/shop/?q=&category=&brand=&page=` | Server-rendered on each request; not indexed when filtered |
| Services | `/services/…` | Cached |
| Articles | `/{slug}/` | Cached |
| Cart, checkout, request a quote | `/cart/`, `/checkout/`, `/request-a-quote/` | Not indexed, except the quote page |

### Pagination and skeletons

- Pages have real, crawlable links. Page 1 has a single URL, and pages past the end return 404.
- Shimmer skeletons appear while moving between pages and in the admin.
- **Public pages do not use a page-level `loading.tsx`.** In testing it put the products in a hidden block that needs JavaScript to appear. It can also make missing pages return 200 instead of 404. Skeletons are triggered by client navigation instead.

### Design

Red Lock Shield branding on a light, clean, technical layout, designed for the phone first and then widened for desktop. Large areas are red, not black. Staff pages use a bottom tab bar and cards instead of tables on phones. From zny.ae we take only the ideas: large search, category strip, WhatsApp cart and bulk enquiry. No layout, text or artwork is copied. Mobile comes first, with a fixed "Add to cart" and "WhatsApp" bar on product pages.

### Search

Matches the start of words and the parts inside part numbers, so `65ah` finds `KPH65Ah-12N`. It covers name, SKU and brand. It does not correct spelling; Atlas Search can be added later if search logs show a need.

## 5. Orders and leads

1. The customer adds items. Products without a price can be added and are marked "Price on request".
2. Checkout asks for name, phone and emirate. Email, company, address and notes are optional.
3. The server recalculates every price, saves the order and creates or updates the customer and lead.
4. The customer sees the order number and a WhatsApp button containing the order summary.

An order without a price on every line becomes a quote request, so no false total is shown.

Other lead sources: quote form, bulk or BOQ upload, service enquiry, contact form and product WhatsApp button. Each stores its page, referrer and campaign tags. A WhatsApp click with no contact details is counted as a click, not as a lead.

## 6. Admin and CRM

| Area | What staff can do |
|---|---|
| Dashboard | Unanswered chats, new leads, follow-ups due, open orders, lead sources |
| Leads | Pipeline of New, Contacted, Quoted, Won and Lost; assign, note, set follow-up |
| Customers | One timeline of orders, quotes, messages and notes per phone number |
| Inbox | WhatsApp conversations, "Not replied" filter with waiting time, assignment |
| Orders | New, Confirmed, Preparing, Delivered, Cancelled; edit items; payment noted by hand |
| Quotations | Numbered PDF with VAT and TRN, validity date, convert to order |
| Lead desk | HR sees every new lead, assigns it, and sees who has room |
| Tasks | Anyone can give a task to anyone, with a due date and a link to a lead, order, invoice or product |
| Team | HR and Admin see leads, wins, reply time, open and overdue tasks per person |
| Invoices | UAE tax invoice from an order, payments, overdue list, credit notes, e-invoice status |
| Carts | Abandoned carts that contain contact details |
| Catalogue | Products, categories, brands, images, prices, stock, bulk price edit by CSV |
| Pages | Every section of the home page and the other customer pages: add, edit, hide, reorder, preview, publish, restore (section 6a) |
| Content | Articles, services, FAQs, SEO title and description, redirects |
| Settings | VAT, delivery, phones, opening hours, staff and roles |

### Roles

| Role | Main job |
|---|---|
| Admin | Sees and changes everything |
| HR and lead manager | Receives all leads, assigns them, watches progress and replies, assigns tasks |
| Sales | Own leads, own customers' chats, quotations |
| Orders | Confirms stock, prepares and delivers orders |
| Accounts | Invoices, payments, credit notes, VAT totals |
| Catalogue | Products, prices, articles and SEO |

One person can hold several roles. Everyone can create and receive tasks. A service technician role can be added when refill and AMC jobs are planned in the system.

A lead that gets no reply returns to the lead desk after a time HR chooses (2 hours at first). Performance figures cover work in this system only: leads, replies, orders and tasks. Staff are told what is measured.

Permission checks run on the server for every action, and changes to orders, prices, settings and staff are logged.

## 6a. Page editor

Admin can change what customers see without a developer.

- **Pages built from sections:** home, about, contact, request a quote, services, policy pages and any new page admin creates.
- **Section types:** hero, promo tiles, category tiles, product row, "What could burn" guide, service tiles, brands, steps, questions, guides, text, image and text, contact details, enquiry form.
- **Per section:** edit text, images, links, colour theme and chosen products; hide; copy; move up or down; delete.
- **Site-wide:** announcement line, header and footer menus, phones, opening hours, delivery and warranty lines on product pages.
- **Categories:** intro text, picture and questions are edited on the category.
- **Draft first:** customers see changes only after "Publish". The editor shows phone and desktop previews. The last 20 published versions can be restored.
- **Limits:** colours come from a fixed set of themes, so an edit cannot break layout, contrast or phone behaviour. The home page always keeps exactly one main heading. Product prices always come from the catalogue.
- Admin and Catalogue can edit. Every publish is recorded with the person and time.

## 7. WhatsApp

- **Before connection:** website orders and leads are saved, WhatsApp opens on the customer's phone, and staff mark replies by hand.
- **After connection:** incoming messages create or match a customer by phone. Replies from the admin are sent through Meta. With coexistence, replies made in the WhatsApp Business app are also reported to us, so "Not replied" stays accurate.
- **24-hour rule:** free-form replies are possible only within 24 hours of the customer's last message. After that the admin offers approved templates.
- **Cost:** Meta has charged for replies sent through the API since 1 October 2026. Current UAE rates must be checked before connection.
- **Unconfirmed:** whether coexistence is available for UAE numbers. If it is not, use a separate number for the API so the existing app keeps working.
- Only customers who agreed receive marketing messages.

## 7a. Invoices and UAE e-invoicing

- The Ministry of Finance says a PDF, image or email is not an e-invoice. An e-invoice is structured data exchanged through an accredited provider.
- Dates published by Zoho: businesses with revenue of AED 50 million or more go live on 1 January 2027. Smaller businesses appoint a provider by 31 March 2027 and go live on 1 July 2027. **Confirm with your accountant**, because the ministry's page shows its timeline only as an image and a further amendment (Decision 269 of 2026) is listed.
- Consumer (B2C) sales appear to be outside the current scope. This is not confirmed from an official page.
- Flow: order or quotation, draft invoice, check, issue in Zoho Books through its API, store the official number, PDF and e-invoice status here.
- Zoho Books owns the official number sequence, so two systems never create competing numbers. Until it is connected, invoices stay as drafts.
- A full tax invoice shows: the words "Tax Invoice", number, invoice and supply dates, both parties' names, addresses and TRNs, each line's quantity, unit price, discount, VAT rate and VAT, and totals in AED. A simplified version is allowed for buyers without VAT registration, or below AED 10,000.
- Issued invoices are never edited. Corrections use a tax credit note.
- Zoho states e-invoicing needs the Professional plan or higher, with 100 e-invoices free each year. Prices must be confirmed before purchase.

## 8. SEO, GEO and AEO

- One H1, unique title, description and canonical on every indexable page.
- Structured data: Organization with local business details, Product with Offer only when a price exists, Breadcrumb, Article, Service. FAQ content is shown on the page as well as marked up. No invented ratings or reviews.
- Sitemaps split by type, with real modification dates.
- `robots.txt` allows search and AI crawlers. `llms.txt` lists key pages; its effect is unproven, but it costs little.
- Category pages open with a short, direct answer and include buying guidance, UAE compliance notes checked by the owner, and FAQs.
- Tags: the 402 single-product tags redirect to their product. Tags with 2 to 4 products are kept but not indexed. Tags with 5 or more stay indexable.
- Any page with Search Console clicks is reviewed by hand before it is merged or redirected.
- Overlapping articles are merged into the strongest one with 301 redirects.
- Google Business Profile, Merchant Center and Search Console need the owner's access.

## 9. Data

Money is stored as whole fils. Phones are stored in international format. Main collections:

`products`, `categories`, `brands`, `tags`, `articles`, `services`, `redirects`, `customers`, `leads`, `orders`, `quotes`, `invoices`, `payments`, `tasks`, `carts`, `conversations`, `messages`, `activities`, `counters`, `settings`, `pages`, `pageVersions`, `auditLog`, plus Better Auth's own collections.

Orders and quotes keep a copy of product name and price, so later catalogue edits never change old documents.

## 10. Security and reliability

- Strong staff passwords, rate-limited sign-in and secure cookies.
- All input is validated on the server; public forms use Turnstile and rate limits.
- WhatsApp webhooks are accepted only with a valid Meta signature and processed once per message ID.
- File uploads go directly to R2 through short-lived signed links with type and size limits. BOQ files are private.
- If WhatsApp fails, the order or message stays saved and is shown as unsent.
- Daily database backups, with one test restore before launch.

## 11. Accounts and running costs

| Service | Plan needed | Why |
|---|---|---|
| Vercel | Pro | Reminders need cron jobs more than once a day, which the free plan refuses. Confirm commercial-use terms too |
| MongoDB Atlas | Flex or higher | Daily backups. The free tier's backup is only a private preview |
| Cloudflare R2 | Pay as you go | The images measured are roughly 80 MB before resizing |
| Meta WhatsApp | Pay per message | See section 7 |
| Zoho Books | Professional or higher | Official invoices and e-invoicing, see section 7a |

Current prices must be confirmed on each provider's site before purchase.

## 12. Not in the first release

Online card payment, customer accounts, Arabic, refill and AMC reminders, one-click reorder, automatic AI replies. The data model leaves room for them. Arabic is the most valuable next step for search.

## 13. Questions for the owner

| # | Question | Assumption until answered |
|---|---|---|
| 1 | Do listed prices include 5% VAT? The owner is checking | Not included, shown as "+ VAT" |
| 2 | What is the delivery fee below AED 1,000? | "Confirmed with your order" |
| 3 | Both numbers are in use (+971 54 581 5314 and +971 54 998 5432). Which one opens from the website? | +971 54 581 5314 for the website, both in the inbox |
| 4 | Company legal name and TRN for quotations? | Quotation PDF stays off |
| 5 | WordPress admin is with the developer; the owner's partner is asking. Search Console access? | Import public data only |
| 6 | Names and roles of the staff? | One Admin account, more added later |
| 7 | Do you already use Zoho Books, and is yearly revenue under AED 50 million? | No account yet, under AED 50 million |

None of these blocks phase 1. Questions 1 to 4 must be answered before phase 2 is finished.
