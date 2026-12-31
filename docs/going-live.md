# Going live

Follow these steps in order. The old site keeps running until step 7. The full ordered launch checklist (owner inputs, data cleanup, smoke tests, rollback) is [launch-readiness.md](launch-readiness.md).

## 1. Accounts to open

| Account | Plan | Why |
|---|---|---|
| Vercel | Hobby works for testing; **Pro** recommended for the live shop | Runs the website. `vercel.json` runs reminders once daily (04:00 UTC / 08:00 Dubai) so Hobby deployment succeeds; on Pro, restore `*/15 * * * *` for 15-minute reminders, broadcast batches and waited automations |
| MongoDB Atlas | M10 or larger is safest, Flex is enough to start | The database. Choose a region close to the Vercel region |
| Cloudflare | Free, with R2 switched on | Photos and customer files, plus Turnstile against form spam |

## 2. Settings

Add the names listed in [settings.md](settings.md) in Vercel. Keep `SITE_URL` on the test address at first. Search engines stay blocked until it is `https://www.lockshieldcart.com`.

In Atlas, allow connections from Vercel. The build also reads the database, so it must be filled (step 3) before the first deployment.

## 3. Copy the shop

On this computer, start the local database with `npm run db`. Put `MONGODB_URI` and the four `R2_` names in `.env`. In a second terminal run `npm run check-setup`, which tests both services without showing a key, then `npm run copy-to-live`. Customers, orders and staff are never copied. It stops without changing anything if the database already holds another website. Run `npm run build` again afterwards.

Customers attach files straight to R2, so the bucket needs one rule. In Cloudflare open R2, the bucket, Settings, CORS policy, and add this. If the bucket already has rules for another website, add this one next to them. Note uploads from a Vercel preview/test address fail CORS until that exact origin is added too — add it temporarily or test uploads after the domain move:

```json
[{ "AllowedOrigins": ["https://www.lockshieldcart.com", "http://localhost:3100"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
```

## 4. First admin

Set `ADMIN_USERNAME` and `ADMIN_PASSWORD` (at least 10 characters) and sign in with them at `/admin/`. This works once, while no admin exists. Remove both settings afterwards. Or run `npm run create-admin -- "Full name" name@company.com`. It prints a password once. Sign in at `/admin/`, choose a new password, then add the other staff under Staff and roles.

## 5. Fill in Settings in the admin

- Legal name on the trade licence, and the 15-digit TRN. Tax invoices and customer quotations stay off until both are there.
- Whether the website prices include VAT. Ask the accountant, and only tick the accountant-confirmed box after they confirm.
- Address, opening hours, public email, and each phone number (WhatsApp for orders, second mobile, office). The code defaults for hours/numbers are placeholders until confirmed.
- Free-delivery threshold and the delivery charge below it (the AED 1,000 threshold is a code default, not a confirmed offer), delivery/pickup/returns terms, and warranty wording — check the default "Free delivery"/"1-year warranty" product points are true before launch.
- Bank details, homepage facts/hero, menus and announcement. Full owner-input and data-cleanup list: [launch-readiness.md](launch-readiness.md) phases 1–2.

## 6. Try it on the test address

Place an order, send an enquiry with a file, assign the lead, make a quotation, and print an invoice draft. Check that photos open.

## 7. Move the domain

1. Lower the DNS waiting time (TTL) the day before.
2. Point `www.lockshieldcart.com` to Vercel, and let `lockshieldcart.com` redirect to `www`.
3. Change `SITE_URL` to exactly `https://www.lockshieldcart.com` (no trailing slash) and deploy again. Check `robots.txt` now allows crawling and canonicals use the www address.
4. In Google Search Console (domain property verified by DNS TXT before the move), send `https://www.lockshieldcart.com/sitemap.xml`, then check legacy WordPress URLs open or redirect in one step — see [launch-readiness.md](launch-readiness.md) phase 7.
5. Set `NEXT_PUBLIC_GA_ID` to the Google Analytics 4 measurement ID (`G-…`) in Vercel before launch so launch traffic is not lost, and deploy again. Until it is set, no analytics loads; the staff admin is never tracked.
6. Keep the WordPress backup for at least three months.

Every address of the old site either opens or leads to its new page in one step.

## Safety: what only you can do

The website protects its own pages, forms and files. These settings are in your accounts, so nobody can do them from the code:

1. **Database.** Give this shop its own database user in Atlas, with read and write rights on `lockshield_shop` only. Then a problem in one website can never reach the other. Switch on daily backups.
2. **Storage.** In Cloudflare open R2, the bucket, Settings, and check that the public `r2.dev` address is off and no public domain is connected. Make a key for this bucket only, not for the whole account.
3. **Form spam.** In Cloudflare → Turnstile → Add widget (Managed), add hostnames `www.lockshieldcart.com`, `lockshieldcart.com` and `localhost`. Put the public Site Key in `TURNSTILE_SITE_KEY` and the private Secret Key in `TURNSTILE_SECRET_KEY` in Vercel, then redeploy. Both are needed.
4. **Accounts.** Switch on two-step sign-in for Vercel, MongoDB, Cloudflare, Meta, Zoho and the domain company. Most shops are lost through these accounts and not through the website.
5. **Secrets.** Make a new `BETTER_AUTH_SECRET` and `CRON_SECRET` for the live site. If a key was ever sent in a chat or an email, make a new one.
6. **First admin.** Remove `ADMIN_USERNAME` and `ADMIN_PASSWORD` after the first sign-in.
7. **Staff.** One account for each person. Switch an account off on the day someone leaves. The history page shows sign-ins, exports and too many wrong passwords.
8. **Updates.** Run `npm audit` once a month and install the fixes.

## 8. Later: WhatsApp and Zoho

- **WhatsApp Business Platform.** Until it is connected, customers reach you through WhatsApp links and staff mark leads as answered by hand. After connecting, chats arrive in Work → WhatsApp inbox by themselves. You need a Meta Business account, a WhatsApp Business Account, a dedicated Cloud API number (a number already in the phone app may not be reusable — check coexistence with Meta before touching the live number), a Meta app with the WhatsApp product, and a permanent System User token. Set `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (plus `WHATSAPP_BUSINESS_ID` for templates) in Vercel, redeploy, then in the Meta app set the webhook to `https://www.lockshieldcart.com/api/whatsapp/webhook/` with the same verify token and subscribe to `messages`. Free-form replies only work within 24 hours of the customer writing; later replies need approved templates. The admin Settings → Connections card has the same steps.
- **Zoho Books.** Invoices are drafted here and get their official number from Zoho. Staff type the number in. A direct connection can be added once the Zoho account exists.
- **Broadcasts and automations.** After WhatsApp is connected, create and get templates approved in WhatsApp Manager first — broadcasts and automation template actions can only use approved templates, and only to customers who opted in (STOP on WhatsApp opts a customer out). Check the audience preview and estimated cost before sending; the estimate is not Meta's bill. Sending and waited automation actions ride the same reminder cron, in small batches — once daily on Hobby, so broadcasts/waited actions can wait up to a day; restore the 15-minute schedule on Pro before relying on them. For automation webhooks, set `CRM_WEBHOOK_SECRET` (see [settings.md](settings.md)) and verify the `X-LockShield-Signature` HMAC on the receiving side; webhook addresses must be public `https://`. There is no CRM API/MCP/AI assistant yet (Phase 4, not built).

## Checks

Run these against a local copy. `demo.ts` empties the local customers, orders and staff first, and refuses to run on any other database. Before launch also run `npm run typecheck`, `npm run build` and `npm run dev` (screenshot + smoke checklist in [launch-readiness.md](launch-readiness.md) phases 6 and 8).

```
npm run typecheck
npm test
npm run build
npx tsx scripts/verify/demo.ts
npx tsx scripts/verify/login.mts
npx tsx scripts/verify/access.mts
npx tsx scripts/verify/security.mts
npx tsx scripts/verify/flow-staff.mts
npx tsx scripts/verify/flow-pages.mts
npx tsx scripts/verify/flow-catalogue.mts
npx tsx scripts/verify/flow-shop.mts
npx tsx scripts/verify/urls.mts
npx tsx scripts/verify/quality.mts
```

## Seeing your changes on this computer

`npm start` builds the website again by itself when the code is newer than the last build (about a minute). While the database is still empty the website opens with a short "opens soon" page, and the terminal says so in one line. After `npm run copy-to-live`, stop the website with Ctrl+C and run `npm start` once more.
