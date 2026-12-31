import { ChevronDown, Mail } from "lucide-react";
import { smtpProblems } from "@/core/email";
import { env, isLiveDomain } from "@/env";
import { testEmail } from "@/server/actions/manage";
import { ActButton } from "./act";
import { Chip, Fold } from "./ui";

type Row = { label: string; note: string; missing: string[]; total: number; deferred?: boolean; children: React.ReactNode };
const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded-md bg-soft px-1.5 py-0.5 text-[.8125rem] font-semibold break-all select-all">{children}</code>;
const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener" className="font-semibold text-blue underline underline-offset-2">{children}</a>;
const Steps = ({ items }: { items: React.ReactNode[] }) => <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[.9375rem] leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ol>;
const Names = ({ names }: { names: string[] }) => <p className="mt-2.5 flex flex-wrap gap-1.5">{names.map((n) => <Code key={n}>{n}</Code>)}</p>;
const Where = () => <p className="mt-2.5 text-sm text-mut">In Vercel, open the project, then Settings, then Environment Variables. Set the values for Production and deploy again. For local testing put the same names in the project <Code>.env</Code> file and restart <Code>npm run dev</Code>. Never paste secret values into chat or email.</p>;

function Connection({ label, note, missing, total, deferred, children }: Row) {
  const ok = missing.length === 0, partly = !ok && missing.length < total, later = !!deferred && !ok;
  return <details className="fold border-t border-line">
    <summary><span className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-0.5 sm:grid-cols-[minmax(0,1fr)_10rem]"><span className="min-w-0"><strong className="block font-semibold break-words">{label}</strong><span className="block text-sm break-words text-mut">{note}</span></span><Chip t={ok ? "Connected" : later ? "For later" : partly ? "Half done" : "Not connected"} k={ok ? "g" : later ? "n" : partly ? "a" : "r"} /></span><ChevronDown size={18} aria-hidden className="chev" /></summary>
    <div className="px-4 pt-3 pb-4">
      {!ok && <p className="mb-2 rounded-lg bg-warnt px-3 py-2 text-[.9375rem]">Still missing: {missing.map((m, i) => <span key={m}>{i > 0 && ", "}<Code>{m}</Code></span>)}</p>}
      {children}
    </div>
  </details>;
}

const missingOf = (pairs: [string, unknown][]) => pairs.filter(([, v]) => !v).map(([n]) => n);

/** Status is read from setting names only. Secret values are never shown. */
export function Connections() {
  const wa = missingOf([["WHATSAPP_TOKEN", env.WHATSAPP_TOKEN], ["WHATSAPP_PHONE_ID", env.WHATSAPP_PHONE_ID], ["WHATSAPP_APP_SECRET", env.WHATSAPP_APP_SECRET], ["WHATSAPP_VERIFY_TOKEN", env.WHATSAPP_VERIFY_TOKEN]]);
  const turnstile = missingOf([["TURNSTILE_SITE_KEY", env.TURNSTILE_SITE_KEY], ["TURNSTILE_SECRET_KEY", env.TURNSTILE_SECRET_KEY]]);
  const r2 = missingOf([["R2_ENDPOINT", env.R2_ENDPOINT], ["R2_BUCKET", env.R2_BUCKET], ["R2_ACCESS_KEY_ID", env.R2_ACCESS_KEY_ID], ["R2_SECRET_ACCESS_KEY", env.R2_SECRET_ACCESS_KEY]]);
  /* Photo address: server reads MEDIA_BASE_URL/R2_PUBLIC_URL, browser code can only
     see NEXT_PUBLIC_MEDIA_BASE_URL (baked in at build time). One without the other
     breaks pictures in compare/cart/search/CRM, so name the missing twin. Raw
     process.env here, because env.ts aliases them together and would hide it. */
  const mediaServer = (process.env.MEDIA_BASE_URL || process.env.R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  const mediaPublic = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL || "").trim().replace(/\/+$/, "");
  const mediaMissing = mediaServer && !mediaPublic ? ["NEXT_PUBLIC_MEDIA_BASE_URL"] : mediaPublic && !mediaServer ? ["MEDIA_BASE_URL"] : [];
  const mediaMismatch = !!mediaServer && !!mediaPublic && mediaServer !== mediaPublic;
  const smtp = smtpProblems(env);
  const off = [wa, turnstile, [...r2, ...mediaMissing], smtp].filter((l) => l.length).length;
  return <Fold title="Connections" id="connections" now={off ? "Some services are not connected yet" : "WhatsApp, photos, email and the spam check are connected"}><p className="px-4 pt-3 pb-3">This part is for the person who looks after the website. Each service shows what is missing and how to connect it.</p>
    <Connection label="WhatsApp Business" note="Customer chats arrive here and you answer from here" missing={wa} total={4} deferred>
      <Steps items={[
        <>You need a Meta Business account with a WhatsApp Business Account (WABA). Open <Ext href="https://business.facebook.com/">Meta Business Suite</Ext> and finish business verification if Meta asks.</>,
        <>Use a dedicated business number for the Cloud API. A number already active in the WhatsApp / WhatsApp Business phone app cannot simply be used again. Meta may offer coexistence for some numbers, otherwise register a new number and do not use it in the phone app.</>,
        <>In <Ext href="https://developers.facebook.com/apps/">Meta for Developers</Ext> create an app, add the WhatsApp product, connect the WABA and number, and copy the Phone Number ID.</>,
        <>Create a permanent access token (System User in Business Settings with WhatsApp permissions). Do not use the temporary 24-hour test token for the live shop.</>,
        <>Copy the App Secret from the Meta app settings. Invent a long random verify token yourself. The same text goes in Meta and in <Code>WHATSAPP_VERIFY_TOKEN</Code>.</>,
        <>In the Meta app open WhatsApp, then Configuration. Set the callback URL below, enter the verify token, verify, then subscribe to the <strong>messages</strong> webhook field.</>,
        <>After the values are set and the site is redeployed, send a WhatsApp message to the business number. It should appear under <strong>WhatsApp, Chats</strong>. Free-form replies work within 24 hours of the customer writing; after that use an approved template message.</>,
      ]} />
      <p className="mt-2.5 text-sm">Webhook / callback URL (only the live website, Meta cannot reach a test copy):<br /><Code>https://www.lockshieldcart.com/api/whatsapp/webhook/</Code></p>
      <Names names={["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_BUSINESS_ID"]} />
      <p className="mt-1.5 text-sm text-mut"><Code>WHATSAPP_BUSINESS_ID</Code> is the WABA ID. It is optional for receiving and replying, but needed to load approved templates for messages after the 24-hour window.{env.WHATSAPP_BUSINESS_ID ? "" : " It is not set yet."}</p>
      <Where />
    </Connection>
    <Connection label="Photos and files" note="Cloudflare R2" missing={[...r2, ...mediaMissing]} total={6}>
      <Steps items={[<>In <Ext href="https://dash.cloudflare.com/">Cloudflare</Ext> open R2, create the bucket and an R2 API token limited to that bucket.</>, <>Copy the S3 endpoint, bucket name, access key ID and secret access key into the four names below. To keep files in a folder inside the bucket, write the bucket as <Code>bucket/folder</Code>.</>, <>Product photos can load from a public address (for example <Code>https://cdn.lockshield.ae/lockshield_cart</Code>, folder included). If you use one, set it under <strong>both</strong> <Code>MEDIA_BASE_URL</Code> and <Code>NEXT_PUBLIC_MEDIA_BASE_URL</Code>, same value: the server reads the first, but compare, cart, search and CRM pictures are built in the browser, which can only see the <Code>NEXT_PUBLIC_</Code> name. That name is baked in when the site is built, so changing it needs a redeploy. Leave both empty and photos load through the site itself at <Code>/media</Code>.</>, <>A public address makes everything under it reachable by anyone who knows the address, customer files included. Only point it at a folder or bucket meant to be public.</>]} />
      {mediaMismatch && <p className="mb-2 rounded-lg bg-warnt px-3 py-2 text-[.9375rem]"><Code>MEDIA_BASE_URL</Code> and <Code>NEXT_PUBLIC_MEDIA_BASE_URL</Code> are set to different addresses. Make them the same value, then redeploy, or some pictures will break.</p>}
      <Names names={["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "MEDIA_BASE_URL", "NEXT_PUBLIC_MEDIA_BASE_URL"]} /><Where />
    </Connection>
    <Connection label="Email (SMTP)" note="New order/enquiry alerts, quotations, invoices and staff password reset links" missing={smtp} total={5}>
      <Steps items={[
        <>Use the mailbox the shop sends from, for example <Code>sales@lockshieldcart.com</Code>. Your mail host (Google Workspace, Microsoft 365, Zoho, or the domain host) shows its SMTP host, port and sign-in name in its mail settings.</>,
        <>Port <Code>465</Code> means secure connection from the start. Port <Code>587</Code> upgrades with STARTTLS. Leave <Code>SMTP_SECURE</Code> empty unless your host says otherwise; the site refuses to send the password without encryption.</>,
        <>If the mailbox uses two-step sign-in, create an <strong>app password</strong> for this website and use that as <Code>SMTP_PASS</Code>. Never use the main mailbox password, and never paste it into chat.</>,
        <><Code>SMTP_FROM</Code> is what customers see, for example <Code>Lock Shield Cart &lt;sales@lockshieldcart.com&gt;</Code>. It must be an address the mailbox is allowed to send as.</>,
        <>For mail to reach inboxes, the domain needs <strong>SPF, DKIM and DMARC</strong> records in DNS, set up with the mail host. Without them, quotations and invoices land in spam.</>,
        <>New website orders and enquiries email the shop automatically, and the customer gets a confirmation if they gave an email. Alerts go to <Code>ORDER_NOTIFY_EMAIL</Code> if set, otherwise to the <Code>SMTP_FROM</Code> address. Set <Code>ORDER_NOTIFY_EMAIL</Code> when a different inbox should receive order alerts.</>,
        <>After setting the names and redeploying, press <strong>Send test email</strong>. It sends a real email to your own staff address.</>,
      ]} />
      <Names names={["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "SMTP_FROM", "SMTP_SECURE", "ORDER_NOTIFY_EMAIL"]} />
      <p className="mt-1.5 text-sm text-mut"><Code>ORDER_NOTIFY_EMAIL</Code> is optional: empty means order/enquiry alerts go to the <Code>SMTP_FROM</Code> address{env.ORDER_NOTIFY_EMAIL ? "." : " (not set yet)."}</p>
      <p className="mt-1.5 text-sm text-mut"><Code>SMTP_SECURE</Code> is optional: <Code>true</Code> for port 465, <Code>false</Code> for STARTTLS ports. Empty means the site works it out from the port.</p>
      <div className="mt-3"><ActButton action={testEmail} ask={{ title: "Send a test email?", text: "A real test email goes to your own staff address.", yes: "Send test email", no: "Cancel" }} className="btn btn-soft"><Mail size={18} aria-hidden />Send test email</ActButton></div>
      <Where />
    </Connection>
    <Connection label="Spam check on forms" note="Cloudflare Turnstile" missing={turnstile} total={2}>
      <Steps items={[
        <>Open <Ext href="https://dash.cloudflare.com/?to=/:account/turnstile">Cloudflare Turnstile</Ext> (Dashboard, Turnstile, Add widget). You do not need the domain DNS in Cloudflare for this.</>,
        <>Name the widget e.g. Lock Shield Cart. Add hostnames <Code>www.lockshieldcart.com</Code>, <Code>lockshieldcart.com</Code> and <Code>localhost</Code> for local testing. Choose Managed mode.</>,
        <>Cloudflare gives two keys. The <strong>Site Key is public</strong>, the form shows it to browsers. The <strong>Secret Key is private</strong>, never share it.</>,
        <>Put both names below in Vercel (and local <Code>.env</Code> for localhost), redeploy / restart, then open a quote or contact form: the Turnstile box should appear above the send button. Both keys are needed together. If one is missing in production, forms are treated as unverified: capped per connection/phone/email and spam-scored, and suspicious enquiries/orders are held for staff instead of emailing or reserving stock.</>,
        <>Built in even without Turnstile: honeypot, fill-time, per-IP/phone/email rate limits, duplicate keys, link/keyword/disposable-email scoring, single-use BOQ upload tickets. Verify after redeploy: send a real test enquiry (should arrive + email), then check Enquiries for any held possible-spam items.</>,
      ]} />
      <Names names={["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]} /><Where />
    </Connection>
    <Connection label="Reminders" note="Alerts for late replies, follow-ups and tasks" missing={missingOf([["CRON_SECRET", env.CRON_SECRET]])} total={1}>
      <Steps items={[<>Invent a long random text (at least 16 characters) and set it as <Code>CRON_SECRET</Code> in Vercel.</>, <>Vercel Cron already calls <Code>/api/cron/reminders/</Code> every 15 minutes from <Code>vercel.json</Code> (Pro plan). No outside service to connect.</>]} />
      <Names names={["CRON_SECRET"]} /><Where />
    </Connection>
    <Connection label="Google Analytics" note="Visit counting on the live site" missing={missingOf([["NEXT_PUBLIC_GA_ID", env.NEXT_PUBLIC_GA_ID]])} total={1}>
      <Steps items={[<>In <Ext href="https://analytics.google.com/">Google Analytics</Ext>, open the property for this shop and copy its Measurement ID (it starts with <Code>G-</Code>). Do not create a second property if one already exists for the shop.</>, <>Set it as <Code>NEXT_PUBLIC_GA_ID</Code> in Vercel (Production) and redeploy. The ID is not secret, but still set it as a setting and never paste it into a chat.</>, <>Then open the live site yourself and check that Realtime in Analytics shows your visit. The setting being present does not prove Google is receiving visits.</>]} />
      <Names names={["NEXT_PUBLIC_GA_ID"]} /><Where />
    </Connection>
    <Connection label="Google can list this site" note="Only on the live address" missing={isLiveDomain ? [] : ["SITE_URL"]} total={1}>
      <Steps items={[<>When the domain points to Vercel, set <Code>SITE_URL</Code> to exactly <Code>https://www.lockshieldcart.com</Code>, with www and without a slash at the end, and deploy again. Every other address stays blocked from search engines on purpose, so test copies never compete with the live shop.</>, <>Then submit <Code>https://www.lockshieldcart.com/sitemap.xml</Code> in Google Search Console.</>]} />
      <Names names={["SITE_URL"]} /><Where />
    </Connection>
  </Fold>;
}
