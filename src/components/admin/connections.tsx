import { env, isLiveDomain } from "@/env";
import { Chip, Panel } from "./ui";

type Row = { label: string; note: string; missing: string[]; total: number; deferred?: boolean; children: React.ReactNode };
const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded-md bg-soft px-1.5 py-0.5 text-[.8125rem] font-semibold break-all select-all">{children}</code>;
const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener" className="font-semibold text-blue underline underline-offset-2">{children} ↗</a>;
const Steps = ({ items }: { items: React.ReactNode[] }) => <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ol>;
const Names = ({ names }: { names: string[] }) => <p className="mt-2.5 flex flex-wrap gap-1.5">{names.map((n) => <Code key={n}>{n}</Code>)}</p>;
const Where = () => <p className="mt-2.5 text-sm text-mut">Set the values in Vercel → Project → Settings → Environment Variables (Production), then redeploy. For local testing put the same names in the project <Code>.env</Code> file and restart <Code>npm run dev</Code>. Never paste secret values into chat or email.</p>;

function Connection({ label, note, missing, total, deferred, children }: Row) {
  const ok = missing.length === 0, partly = !ok && missing.length < total, later = !!deferred && !ok;
  const status = ok ? "Connected" : later ? "Connect later" : partly ? "Partly connected" : "Not connected";
  const action = ok ? "View setup" : later ? "Connect later — setup steps" : partly ? "Finish connecting" : "How to connect";
  return <details className="group border-t border-line first:border-0">
    <summary className="grid min-h-14 cursor-pointer list-none gap-x-3 gap-y-2 px-4.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
      <span className="min-w-0"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><strong className="font-semibold break-words">{label}</strong>{later && <span className="inline-block rounded-full bg-bluet px-2 py-0.5 text-[.75rem] font-semibold whitespace-nowrap text-blue">Deferred — owner decision</span>}</span><span className="block text-sm break-words text-mut">{note}{later ? " The Meta number decision is deferred by the owner — this is not a failure." : ""}</span></span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-col sm:items-end sm:gap-1.5"><Chip t={status} k={ok ? "g" : later ? "b" : partly ? "a" : "r"} /><span className="text-[.8125rem] font-semibold whitespace-nowrap text-blue">{action} <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span></span></span>
    </summary>
    <div className="px-4.5 pb-4">
      {!ok && <p className="rounded-xl bg-warnt px-3 py-2 text-sm text-warn">Still missing: {missing.map((m, i) => <span key={m}>{i > 0 && ", "}<Code>{m}</Code></span>)}</p>}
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
  return <Panel title="Connections" id="connections">
    <Connection label="Meta WhatsApp Business" note="Chats arrive in WhatsApp inbox and replies are sent from here" missing={wa} total={4} deferred>
      <Steps items={[
        <>You need a Meta Business account with a WhatsApp Business Account (WABA). Open <Ext href="https://business.facebook.com/">Meta Business Suite</Ext> and finish business verification if Meta asks.</>,
        <>Use a dedicated business number for the Cloud API. A number already active in the WhatsApp / WhatsApp Business phone app cannot simply be reused — Meta may offer coexistence for some numbers, otherwise register a new number and do not use it in the phone app.</>,
        <>In <Ext href="https://developers.facebook.com/apps/">Meta for Developers</Ext> create an app, add the WhatsApp product, connect the WABA and number, and copy the Phone Number ID.</>,
        <>Create a permanent access token (System User in Business Settings with WhatsApp permissions). Do not use the temporary 24-hour test token for the live shop.</>,
        <>Copy the App Secret from the Meta app settings. Invent a long random verify token yourself — the same text goes in Meta and in <Code>WHATSAPP_VERIFY_TOKEN</Code>.</>,
        <>In the Meta app → WhatsApp → Configuration, set the callback URL below, enter the verify token, verify, then subscribe to the <strong>messages</strong> webhook field.</>,
        <>After the values are set and the site is redeployed, send a WhatsApp message to the business number. It should appear under <strong>Work → WhatsApp inbox</strong>. Free-form replies work within 24 hours of the customer writing; after that use an approved template message.</>,
      ]} />
      <p className="mt-2.5 text-sm">Webhook / callback URL (live site only — Meta cannot call localhost):<br /><Code>https://www.lockshieldcart.com/api/whatsapp/webhook/</Code></p>
      <Names names={["WHATSAPP_TOKEN", "WHATSAPP_PHONE_ID", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_BUSINESS_ID"]} />
      <p className="mt-1.5 text-sm text-mut"><Code>WHATSAPP_BUSINESS_ID</Code> is the WABA ID. It is optional for receiving and replying, but needed to load approved templates for messages after the 24-hour window.{env.WHATSAPP_BUSINESS_ID ? "" : " It is not set yet."}</p>
      <Where />
    </Connection>
    <Connection label="Cloudflare R2" note="Photos and files" missing={r2} total={4}>
      <Steps items={[<>In <Ext href="https://dash.cloudflare.com/">Cloudflare</Ext> → R2, create the bucket and an R2 API token limited to that bucket.</>, <>Copy the S3 endpoint, bucket name, access key ID and secret access key into the four names below.</>, <>Keep the bucket private — customer files live in it. Do not switch on the public r2.dev address.</>]} />
      <Names names={["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]} /><Where />
    </Connection>
    <Connection label="Spam check on forms" note="Cloudflare Turnstile" missing={turnstile} total={2}>
      <Steps items={[
        <>Open <Ext href="https://dash.cloudflare.com/?to=/:account/turnstile">Cloudflare Turnstile</Ext> (dashboard → Turnstile → Add widget). You do not need the domain DNS in Cloudflare for this.</>,
        <>Name the widget e.g. Lock Shield Cart. Add hostnames <Code>www.lockshieldcart.com</Code>, <Code>lockshieldcart.com</Code> and <Code>localhost</Code> for local testing. Choose Managed mode.</>,
        <>Cloudflare gives two keys. The <strong>Site Key is public</strong> — the form shows it to browsers. The <strong>Secret Key is private</strong> — server only, never share it.</>,
        <>Put both names below in Vercel (and local <Code>.env</Code> for localhost), redeploy / restart, then open a quote or contact form: the Turnstile box should appear above the send button. Both keys are needed — site key alone shows the box without checking, secret alone checks without a box.</>,
      ]} />
      <Names names={["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"]} /><Where />
    </Connection>
    <Connection label="Reminder job" note="Alerts for late replies, follow-ups and tasks" missing={missingOf([["CRON_SECRET", env.CRON_SECRET]])} total={1}>
      <Steps items={[<>Invent a long random text (at least 16 characters) and set it as <Code>CRON_SECRET</Code> in Vercel.</>, <>Vercel Cron already calls <Code>/api/cron/reminders/</Code> every 15 minutes from <Code>vercel.json</Code> (Pro plan). No outside service to connect.</>]} />
      <Names names={["CRON_SECRET"]} /><Where />
    </Connection>
    <Connection label="Google Analytics" note="Visit counting on the live site" missing={missingOf([["NEXT_PUBLIC_GA_ID", env.NEXT_PUBLIC_GA_ID]])} total={1}>
      <Steps items={[<>In <Ext href="https://analytics.google.com/">Google Analytics</Ext>, open the property for this shop and copy its Measurement ID (it starts with <Code>G-</Code>). Do not create a second property if one already exists for the shop.</>, <>Set it as <Code>NEXT_PUBLIC_GA_ID</Code> in Vercel (Production) and redeploy. The ID is public — it is shown to browsers — but still set it as a setting, never paste it into chat.</>, <>Then open the live site yourself and check Analytics → Realtime shows your visit. The setting being present does not prove Google is receiving visits.</>]} />
      <Names names={["NEXT_PUBLIC_GA_ID"]} /><Where />
    </Connection>
    <Connection label="Google can list this site" note="Only on the live address" missing={isLiveDomain ? [] : ["SITE_URL"]} total={1}>
      <Steps items={[<>When the domain points to Vercel, set <Code>SITE_URL</Code> to exactly <Code>https://www.lockshieldcart.com</Code> — no trailing slash, with www — and redeploy. Every other address stays blocked from search engines on purpose, so test copies never compete with the live shop.</>, <>Then submit <Code>https://www.lockshieldcart.com/sitemap.xml</Code> in Google Search Console.</>]} />
      <Names names={["SITE_URL"]} /><Where />
    </Connection>
  </Panel>;
}
