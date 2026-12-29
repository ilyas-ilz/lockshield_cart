# Settings to add on the server

Set these in Vercel, under Project, Settings, Environment Variables. Never put real values in a file in this project. When to set each one is in [launch-readiness.md](launch-readiness.md) phase 3; business settings (legal name, TRN, VAT, delivery, phones, hours) live in Admin → Settings, not here.

| Name | Needed | What it is |
|---|---|---|
| MONGODB_URI | Yes | Connection address from MongoDB Atlas |
| MONGODB_DB | No | Database name. `lockshield_shop` if empty, because the company's other website already uses `lockshield` on the same server |
| SITE_URL | Yes | Must start with `https://` on Vercel, otherwise the build stops, because sign-in would not be safe. `https://www.lockshieldcart.com` exactly on the live site (no trailing slash, no apex). Search engines are blocked on every other address |
| BETTER_AUTH_SECRET | Yes | Random text of at least 32 characters |
| CRON_SECRET | Yes | Random text of at least 16 characters, protects the reminder job |
| R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | Yes | Cloudflare R2 storage for photos and files. `R2_BUCKET_NAME` works too. To keep files in a folder write `bucket/folder`. The bucket must not be open to the public, because customer files are kept in it |
| ADMIN_USERNAME, ADMIN_PASSWORD | For the first sign-in | Makes the first admin, at least 10 characters for the password. Ignored once an admin exists, so remove them after the first sign-in |
| MEDIA_BASE_URL | No | Leave it empty (the site then uses its own `/media` address). The website hands out the product photos itself, and the bucket stays closed. A public address opens the whole bucket, customer files included |
| WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN | Later | Meta WhatsApp Cloud API. All four are needed: token + phone ID send, verify token proves the webhook, app secret checks Meta signatures. Webhook: `https://www.lockshieldcart.com/api/whatsapp/webhook/`, subscribe to `messages`. Meta cannot call localhost |
| WHATSAPP_BUSINESS_ID | Later | WhatsApp Business Account (WABA) ID. Optional for chat, needed to load approved templates after the 24-hour reply window |
| TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY | Strongly recommended | Cloudflare Turnstile, stops form spam. Both keys needed: site key is public and draws the box, secret key is private and checks it. Add hostnames `www.lockshieldcart.com`, `lockshieldcart.com`, `localhost` to the widget |
| NEXT_PUBLIC_GA_ID | No | Google Analytics 4 measurement ID (starts with `G-`) for the public shop. Leave it empty and no analytics loads at all; the staff admin is never tracked. WhatsApp, call, quote and form-submit lead events are sent automatically once it is set |
| CRM_WEBHOOK_SECRET | For automation webhooks | Random text of at least 16 characters. Signs outbound automation webhooks (HMAC-SHA256, header `X-LockShield-Signature: sha256=…` over the exact JSON body). Without it webhooks still send but unsigned — set it before enabling any automation webhook, and check the signature on the receiving side. Never share the value in chat or email |

## Pipeline stages (CRM)

- The main Pipeline stages are New, Contacted, Quoted, Won and Lost. Extra board labels such as **Qualified** are optional and are not created automatically: add one per line in Admin → Settings → CRM pipeline and customer fields → Extra pipeline stages, then Save stages. Custom stages are preserved there and shown on the board; reports still use the five main stages.

## Broadcasts and automations (CRM)

- **Broadcasts** (Work → Broadcasts, admin/HR only) send an approved WhatsApp template to a segment (tags, emirate, owner). Only customers who clearly **opted in** receive one; unknown consent and STOP/opted-out are excluded, and consent is checked again for every person at send time. The AED figure is an **estimate** from UAE template rates — Meta bills the real category and country. Sending runs in small batches (about 20 per 15-minute cron run) and unsent messages can be cancelled. This needs `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` and `WHATSAPP_BUSINESS_ID` (to list approved templates), plus the reminder cron (`CRON_SECRET`) running every 15 minutes.
- **Automations** (Work → Automations, admin/HR only) run actions on triggers: inbound keyword, new contact, new lead, chat waiting too long, lead stage, order status. Quick replies only send inside WhatsApp's 24-hour window; template actions only send approved templates to opted-in customers. Webhook actions must be `https://`, cannot point to private/local addresses, time out after 8 seconds, and carry ids only (no phone, name or message text). Use the dry run before switching a rule on; every run is in the run history.
- **Not built yet (Phase 4):** there is no public CRM API, MCP server or AI assistant in this phase. Do not point external tools at the admin expecting an API.
