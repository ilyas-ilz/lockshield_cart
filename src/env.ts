import { z } from "zod";
import { bucketAndFolder, databaseName } from "@/core/connections";

const live = process.env.NODE_ENV === "production";
const need = (dev: string) => (live ? z.string().min(1) : z.string().min(1).default(dev));

const schema = z.object({
  MONGODB_URI: need("mongodb://127.0.0.1:27117/?replicaSet=lockshield"),
  MONGODB_DB: z.string().optional(),
  SITE_URL: z.url().default("http://localhost:3100"),
  BETTER_AUTH_SECRET: (live ? z.string().min(32) : z.string().default("local-development-only-secret-0000000")),
  ADMIN_USERNAME: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  R2_ENDPOINT: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  MEDIA_BASE_URL: z.string().default("/media"),
  R2_PUBLIC_URL: z.string().optional(),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_ID: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().optional(),
  WHATSAPP_BUSINESS_ID: z.string().optional(),
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  NEXT_PUBLIC_GA_ID: z.string().optional(),
  /* Signs outbound CRM automation webhooks (HMAC-SHA256). Name only here; value lives in Vercel/local env. */
  CRM_WEBHOOK_SECRET: z.string().min(16).optional(), 
});
const clean = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ""));
/* Values pasted into a hosting dashboard often carry a stray space, quote or trailing slash;
   storage settings fail silently with any of those, so tidy just those names. */
for (const k of ["R2_ENDPOINT", "R2_BUCKET", "R2_BUCKET_NAME", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "MEDIA_BASE_URL", "R2_PUBLIC_URL"]) {
  if (clean[k]) clean[k] = clean[k].trim().replace(/^["']|["']$/g, "").trim();
}
if (clean.R2_ENDPOINT) clean.R2_ENDPOINT = clean.R2_ENDPOINT.replace(/\/+$/, "");
/** Names people often use instead of ours. The admin names work in any mix of capitals, also on Linux servers. */
clean.R2_BUCKET ??= clean.R2_BUCKET_NAME;
/* R2_PUBLIC_URL is the name Cloudflare shows for a bucket's public address; it means the same as MEDIA_BASE_URL. */
clean.MEDIA_BASE_URL ??= clean.R2_PUBLIC_URL?.replace(/\/$/, "");
for (const ours of ["ADMIN_USERNAME", "ADMIN_PASSWORD"]) clean[ours] ??= Object.entries(clean).find(([k]) => k.toUpperCase() === ours)?.[1];
const parsed = schema.safeParse(clean);
if (!parsed.success) throw new Error("Missing or invalid settings: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
/* Sign-in cookies are only safe over https, and customer links must open for customers. */
if (process.env.VERCEL && !parsed.data.SITE_URL.startsWith("https://")) throw new Error("SITE_URL must be the full https address of the shop, for example https://www.lockshieldcart.com");
const { bucket, folder } = bucketAndFolder(parsed.data.R2_BUCKET);
export const env = { ...parsed.data, MONGODB_DB: databaseName(parsed.data.MONGODB_URI, parsed.data.MONGODB_DB), R2_BUCKET: bucket, R2_FOLDER: folder };
export const isLiveDomain = env.SITE_URL === "https://www.lockshieldcart.com";
