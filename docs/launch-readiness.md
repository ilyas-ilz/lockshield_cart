# Launch readiness — lockshieldcart.com

Ordered checklist from the current PC code to live. Work top to bottom; do not
move the domain (phase 7) until phases 1–6 are ticked. Companion docs:
[going-live.md](going-live.md) (accounts, copy, domain) and
[settings.md](settings.md) (environment variable names — names only, never
values in files, chat or email).

Status key: `[ ]` todo · `[x]` done · **OWNER** = only Muhammed / the company
can supply or approve it. Nothing in this list authorises a deploy, push,
domain or DNS change by itself — each of those is an owner action.

## 0. Freeze and back up first

- [ ] **OWNER** Confirm the launch scope: storefront + admin first; WhatsApp
  Cloud API inbox/broadcasts/automations can launch after (phase 8) without
  blocking the shop. Decide this before phase 7, not during it.
- [ ] **OWNER** Take/keep a full backup of the current WordPress site and its
  database; keep it at least three months after launch (rollback, phase 10).
- [ ] **OWNER** Export the legacy URL list (every indexed WordPress URL:
  products, categories, tags, blog, pages) for the redirect checks in phase 7.
- [ ] Note the exact commit/build that will launch; no code changes after
  phase 6 verification except launch fixes, which re-run phase 6.

## 1. Owner inputs (business facts — do not invent)

These go into Admin → Settings (and product/category data in phase 2). The
code defaults are placeholders until the owner confirms each one — in
particular the default opening hours, phone numbers, "Free delivery over
AED 1,000" and "1-year warranty" product points in
`src/server/default-settings.ts` must not go live unconfirmed.

- [ ] **OWNER** Legal name exactly as on the trade licence.
- [ ] **OWNER** 15-digit TRN. Tax invoices and customer quotations stay off
  until legal name + TRN are both saved.
- [ ] **OWNER** Shop address (confirm the Abu Hail G69 wording), Google Maps
  link, and public email.
- [ ] **OWNER** Phone numbers, each labelled: WhatsApp-for-orders number
  (website buttons open this), second mobile, office/landline. Confirm which
  number is public where — do not assume the .ae enquiry/landline numbers and
  the cart defaults are the same decision.
- [ ] **OWNER** Opening hours (days + times, including Sunday) — confirm
  against the .ae/GBP hours so the two sites do not contradict each other.
- [ ] **OWNER** VAT: default percent (code default 5%), whether website
  prices include VAT or VAT is added on top, per-product exceptions, and tick
  "accountant confirmed" only after the accountant actually confirms.
- [ ] **OWNER** Delivery: free-delivery threshold (code default AED 1,000),
  delivery charge below it (empty = "confirmed with the order"), delivery
  areas/times, pickup option, returns/refund terms as published.
- [ ] **OWNER** Warranty wording per product range (duration, what is
  covered, who honours it) — remove/adjust the default "1-year warranty"
  point if it is not true for everything.
- [ ] **OWNER** Bank details shown on invoices/quotations; who may see them.
- [ ] **OWNER** Default profit-on-cost percent (code default 25%) and who may
  change it per product; confirm existing products are not repriced.
- [ ] **OWNER** Lead handling: reply-alert minutes, lead-desk return minutes,
  auto-share on/off, staff list with one account per person and roles.
- [ ] **OWNER** WhatsApp number decision for the Cloud API (phase 8): a
  dedicated number vs the number already in the WhatsApp phone app
  (coexistence must be checked with Meta before touching a live number).
- [ ] **OWNER** Homepage facts/hero, announcement bar, header/footer menus
  and product points — every claim (delivery, warranty, payment, response
  time) verified true before launch.

## 2. Admin data cleanup (before copying to live)

Do this in the admin that will be copied (phase 4), then spot-check again on
the live admin after the copy.

- [ ] Categories: every live category has a real intro/buying-guide text and
  FAQs (no placeholder, no keyword-stuffed titles); parent/child structure
  and menu links checked; thin/empty categories hidden or noindexed.
- [ ] Products: SKU, brand (no empty brand where the brand is known), specs/
  description, price + VAT treatment, stock quantity/status and low-stock
  level filled for every published product; photos present and opening;
  unpublished/draft products are really meant to be drafts.
- [ ] Duplicate `-2` articles/pages/products: merge into the canonical one,
  redirect the `-2` URL to it in one step, then unpublish/delete the copy.
  Check `/test/` and any other test page the same way — nothing test-shaped
  stays indexable.
- [ ] Internal `/services/` decision: **OWNER** choose one — 301 to the
  matching lockshield.ae service pages, or keep internal pages noindexed.
  Apply it consistently in redirects, sitemap and internal links; services
  must not compete with lockshield.ae for the same searches.
- [ ] Brands/tags: thin brands (few products) noindexed; guide/brand titles
  cleaned of keyword stuffing.
- [ ] Test orders `LSC-2026-00001` and `LSC-2026-00002`: cancel each order
  and mark its linked lead **Lost**. Do not delete — the audit trail (order,
  lead, history) must be preserved. Confirm dashboard totals no longer count
  them as sales.
- [ ] Any other test leads/customers/quotes/invoices/carts: cancel/Lost the
  same way, never hard-delete, so reports stay explainable.
- [ ] Redirects list reviewed: every legacy URL (phase 0) has a one-step
  target; no redirect chains, no redirect to a 404.
- [ ] Staff accounts: real people only, correct roles, test accounts off.

## 3. Environment variables (names only)

Set in Vercel → Project → Settings → Environment Variables (Production;
Preview only if deliberately testing there). Full table in
[settings.md](settings.md). Values come from the owner/accounts — never from
chat, email or a committed file.

- [ ] `MONGODB_URI`, `MONGODB_DB` (shop database, e.g. `lockshield_shop`,
  separate user with read/write on that database only; daily backups on).
- [ ] `SITE_URL` — test address first; at launch exactly
  `https://www.lockshieldcart.com` (no trailing slash, no apex, no http:
  search engines stay blocked on every other value, and the live-domain
  check is an exact match).
- [ ] `BETTER_AUTH_SECRET` (new for live, ≥32 chars), `CRON_SECRET` (new for
  live, ≥16 chars; protects the 15-minute reminder/broadcast/automation
  cron in `vercel.json` — Vercel Pro is required for that schedule).
- [ ] `R2_ENDPOINT`, `R2_BUCKET` (or `R2_BUCKET_NAME`), `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY` — bucket-scoped key. Photo address: either leave
  `MEDIA_BASE_URL` and `NEXT_PUBLIC_MEDIA_BASE_URL` both empty (photos served
  by the site at `/media`, bucket private, customer files stay private), or
  set **both to the same public address** (folder included, e.g.
  `https://cdn.lockshield.ae/lockshield_cart`) and redeploy — browser-built
  pictures (compare, cart, search, CRM) only see the `NEXT_PUBLIC_` name,
  which is baked in at build time. One without the other breaks those
  pictures. A public address exposes everything under it, so only use it
  for a folder/bucket meant to be public.
- [ ] `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` (both; phase 5).
- [ ] `NEXT_PUBLIC_GA_ID` (phase 5; empty = no analytics, admin never
  tracked).
- [ ] WhatsApp (phase 8, can be after shop launch): `WHATSAPP_TOKEN`,
  `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, and
  `WHATSAPP_BUSINESS_ID` for templates/broadcasts.
- [ ] `CRM_WEBHOOK_SECRET` (≥16 chars) — required before enabling any
  automation webhook; without it webhooks send unsigned.
- [ ] `ADMIN_USERNAME`, `ADMIN_PASSWORD` only for the first sign-in, then
  removed (phase 4).
- [ ] Two-step sign-in on Vercel, MongoDB Atlas, Cloudflare, Meta, Zoho and
  the registrar. Rotate any secret that was ever shared in chat/email.

## 4. Copy the shop and create the first admin

Follow [going-live.md](going-live.md) steps 1–4 in order.

- [ ] Accounts ready: Vercel Pro, MongoDB Atlas (region near Vercel),
  Cloudflare with R2 + Turnstile.
- [ ] Atlas network access allows Vercel; the build reads the database, so
  data (phase 2) is copied before the first production deployment.
- [ ] `npm run check-setup` passes (tests Mongo + R2 without showing keys),
  then `npm run copy-to-live`. Customers/orders/staff are never copied; it
  refuses to overwrite another site's database.
- [ ] R2 CORS policy added for customer file uploads (`PUT`, `content-type`)
  with origins `https://www.lockshieldcart.com` and `http://localhost:3100`.
  Note: uploads from a Vercel preview/test address will fail CORS until that
  exact origin is added — either add it temporarily or test uploads after
  the domain move.
- [ ] First admin created (env pair once, or `npm run create-admin`), password
  changed on first sign-in, env pair removed, remaining staff added with
  roles (phase 1 list).
- [ ] Admin Settings filled from phase 1 and saved section by section;
  storefront checked for the saved values (address, phones, hours, VAT
  wording, delivery, warranty points).

## 5. Spam, analytics and search setup (before domain move)

- [ ] Cloudflare Turnstile widget (Managed) with hostnames
  `www.lockshieldcart.com`, `lockshieldcart.com`, `localhost` (plus the test
  hostname while testing, removed afterwards if not needed); site + secret
  keys in Vercel, redeploy, submit a real form and confirm it passes and a
  bot-like submit is challenged/blocked.
- [ ] GA4 property for the cart (separate from lockshield.ae unless the owner
  deliberately wants one property): `NEXT_PUBLIC_GA_ID` set in Vercel before
  launch so launch traffic is not lost; verify in GA4 realtime/debug that
  page views and WhatsApp/call/quote/form-submit events fire on the shop and
  that `/admin/` sends nothing.
- [ ] Google Search Console: **OWNER** verify the domain property by DNS TXT
  at the registrar (do this before the move; it does not affect the old
  site). Sitemap submission itself happens in phase 7, after `SITE_URL` is
  live, so Google never reads a blocked/test sitemap.

## 6. Verification on this PC, then screenshots

Run from `D:\Projects\lockshield cart` and record pass/fail + date here or
in the launch note. Fix-and-rerun, do not launch on a red run.

```
npm run typecheck
npm test
npm run build
npm run dev        # http://localhost:3100 — hard-refresh, check console
```

- [ ] All four pass on the exact launch code; `npm audit` reviewed.
- [ ] The verify scripts in [going-live.md](going-live.md) §Checks pass
  against a local copy (they empty local customers/orders/staff first).
- [ ] Screenshot checklist — desktop **and** phone width, storefront:
  home (top to bottom), shop/category, product (buy box, VAT line, stock),
  cart + mini-cart, checkout, quote request, search/filters/sort, blog/guide,
  contact, footer. No overlap, no placeholder text, prices/VAT/delivery
  wording matches phase 1.
- [ ] Screenshot checklist — desktop **and** phone width, admin: dashboard
  (top and bottom, graphs + period selector), inbox, leads/lead desk,
  customers, orders, quotes, invoices, products + stock sheet, categories,
  broadcasts, automations, settings, staff. Pagination/filter state sane.
- [ ] Someone other than the builder reads the screenshots (owner check) —
  code-only "looks fine" does not count as visual verification.

## 7. Domain move and search launch (owner action)

- [ ] Day before: lower DNS TTL at the registrar.
- [ ] **OWNER** Point `www.lockshieldcart.com` to Vercel; apex
  `lockshieldcart.com` redirects to `www` (one canonical host only).
- [ ] Set `SITE_URL` to exactly `https://www.lockshieldcart.com` and
  redeploy. Confirm: site loads on www, apex 301s to www, http 301s to
  https, `robots.txt` now allows crawling, canonicals/OG/sitemap URLs are
  all `https://www.lockshieldcart.com/...`.
- [ ] Search Console (DNS-verified in phase 5): submit
  `https://www.lockshieldcart.com/sitemap.xml`; request indexing for home,
  top categories and top products; check coverage for blocked/duplicate
  reports over the following days.
- [ ] Legacy URL checks: open a sample of every legacy pattern (product,
  category, tag, blog, page, `-2` duplicates, `/test/`) — each opens or
  301s in **one step** to its new page; fix chains/404s in Admin → Redirects
  and re-check. Confirm internal `/services/` behaves as decided in phase 2.
- [ ] Cross-links live both ways: lockshield.ae → cart (shop links) and cart
  → lockshield.ae (services), with the final www URLs.
- [ ] Re-run the phase 8 smoke tests on the live domain.

## 8. Smoke tests (test address first, then live)

Use clearly-marked test data; afterwards cancel orders + mark leads Lost
(never delete), as in phase 2.

- [ ] Checkout: add to cart (fly-to-cart/mini-cart), checkout with delivery
  below and above the free threshold, VAT totals correct both ways
  (included/excluded setting), order + linked lead created once, stock
  decremented/reserved as designed, confirmation shown.
- [ ] Quote: request-a-quote with a file attachment (R2 upload + admin can
  open it), assign lead, create quotation, customer quote link opens,
  accept quote → exactly one order (no duplicate on re-accept), invoice
  draft prints with legal name/TRN/VAT/bank details.
- [ ] Enquiry/contact + Turnstile: form submits, lead appears, assignment/
  reply-alert timing works, spam check active.
- [ ] WhatsApp links (pre-Cloud-API): every WhatsApp button opens the phase 1
  orders number with a sensible prefilled message; call buttons dial the
  right number.
- [ ] Stock: edit stock in the stock sheet, low-stock flagging, out-of-stock
  product cannot be ordered as if in stock, show-quantity setting honoured.
- [ ] Admin roles: a non-admin account cannot see admin-only areas
  (broadcasts/automations/settings/staff); signed-out `/admin/` redirects to
  login; wrong-password lockout/history visible.
- [ ] Photos: product/category/blog images load in all sizes, no broken
  media URLs, private customer files are not publicly reachable.

### WhatsApp Cloud API, broadcasts, automations (when connecting)

- [ ] Meta Business + WhatsApp Business Account + app with WhatsApp product +
  permanent System User token; number decision from phase 1 confirmed.
- [ ] Env names from phase 3 set, redeploy, then in the Meta app set webhook
  `https://www.lockshieldcart.com/api/whatsapp/webhook/` with the same
  `WHATSAPP_VERIFY_TOKEN` and subscribe to `messages`. Meta cannot call
  localhost — test on the live domain only.
- [ ] Inbound test message arrives in Work → WhatsApp inbox; free-form reply
  inside the 24-hour window works; after 24 hours only approved templates
  can be sent — confirm the admin blocks/warns correctly.
- [ ] Templates created and approved in WhatsApp Manager before any
  broadcast/automation template action; `WHATSAPP_BUSINESS_ID` set so
  approved templates load.
- [ ] Consent: broadcasts/automation templates only to opted-in customers;
  unknown consent excluded; STOP opts out and is honoured at send time;
  audience preview + cost estimate checked (estimate ≠ Meta's bill);
  sending runs in small batches on the 15-minute cron — a big broadcast
  takes a while by design; unsent messages can be cancelled.
- [ ] Automations: dry-run each rule before switching on; webhook actions
  are public `https://` only, signed with `CRM_WEBHOOK_SECRET`
  (`X-LockShield-Signature` HMAC verified on the receiving side), ids only
  in the payload; run history checked after first real triggers.
- [ ] Optional Pipeline label: **Qualified** is not created automatically. If
  the team wants that column, add it in Admin → Settings → CRM pipeline and
  customer fields → Extra pipeline stages and save. Custom stages are board
  labels only; reports still use New, Contacted, Quoted, Won and Lost.
- [ ] There is no CRM API/MCP/AI assistant yet (Phase 4, not built) — do not
  point external tools at the admin expecting an API.

## 9. Rollback plan

- [ ] Before phase 7, write down: registrar/DNS current values, old hosting
  details, WordPress backup location, previous Vercel deployment id.
- [ ] If the new site is broken after the move: first redeploy the previous
  known-good Vercel deployment; if data/domain is the problem, point DNS
  back to the old site (low TTL from phase 7 makes this fast) and set
  `SITE_URL` back so search engines are blocked on the new copy.
- [ ] Orders/leads taken on the new site during a rollback window are
  exported and handled manually — never lost by restoring an old database
  over them. Mongo/R2 data is not rolled back by a DNS change.
- [ ] Decide in advance who can call a rollback and the trigger (e.g.
  checkout down, wrong prices/VAT, admin inaccessible) so it is not debated
  during an incident.

## 10. Post-launch monitoring (first 2 weeks, then monthly)

- [ ] Daily, week 1: Vercel deployment/runtime errors, cron runs every
  15 minutes (reminders/broadcast batches), Mongo Atlas alerts + backups,
  R2 usage, form/lead flow end-to-end with a real enquiry.
- [ ] Search Console: sitemap read, indexed vs submitted, coverage errors,
  legacy URLs returning 404/soft-404, canonical/duplicate reports; GA4:
  traffic, lead events, top landing pages vs the old site.
- [ ] Business checks: new orders/leads answered inside the reply target,
  quote/invoice numbering (Zoho official numbers typed in), stock accuracy,
  broadcast delivery/opt-outs and Meta billing vs estimates.
- [ ] Weekly: `npm audit`, dependency updates, staff account review,
  Turnstile/spam volume, broken-link/redirect sample re-check.
- [ ] Keep the WordPress backup ≥3 months; only then archive/delete with
  owner approval. Record launch date, final `SITE_URL`, GA4 property,
  Search Console property and webhook/template state in the project notes.

## Owner-only blockers (summary)

Legal name + TRN, address/phones/hours confirmation, VAT treatment +
accountant sign-off, delivery/warranty/returns terms, bank details, staff
list/roles, WhatsApp number decision, `/services/` decision, account
creation + 2FA (Vercel Pro/Atlas/Cloudflare/Meta/registrar), DNS/Search
Console verification, domain move, and final visual sign-off. Code and docs
can be ready without these; the shop cannot truthfully go live without them.
### Form spam check

- [ ] Both Turnstile keys set in Vercel Production; widget hostnames include live domain + localhost.
- [ ] Real test enquiry and test order arrive and email the shop.
- [ ] Bot-like submit (no Turnstile token / honeypot) is capped or held, with no shop/customer email and no stock reserved.
- [ ] Held possible-spam leads/orders are reviewed and released or marked spam.
