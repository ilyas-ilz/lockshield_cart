/* Browser code only sees NEXT_PUBLIC_ names (Next.js inlines those at build time);
   MEDIA_BASE_URL/R2_PUBLIC_URL are server-only, so client components that built
   addresses from them silently fell back to /media. Public name first, then the
   server names, so server and browser build the same address. Set
   NEXT_PUBLIC_MEDIA_BASE_URL to the same value as MEDIA_BASE_URL and redeploy
   after changing it — it is baked into the browser bundle at build time. */
/* Tidy paste artefacts here too: env.ts cleans the server names, but browser code
   reads this file directly, so a quoted/padded NEXT_PUBLIC_ value must not break it. */
const BASE = (process.env.NEXT_PUBLIC_MEDIA_BASE_URL || process.env.MEDIA_BASE_URL || process.env.R2_PUBLIC_URL || "/media").trim().replace(/^["']|["']$/g, "").trim().replace(/\/+$/, "") || "/media";
/** No dots in a row, so a name can never climb to another folder. */
export const SAFE_KEY = /^(public|private)\/(?!.*\.\.)[a-z0-9][a-z0-9/_.-]*$/;
/** Most photos one product may have. Enforced in the admin form and again on save. */
export const MAX_PRODUCT_PHOTOS = 12;
/** Address of one stored size. Keys start with "public/". */
export const imageUrl = (key: string, width: 320 | 640 | 1200 = 640) => `${BASE}/${key}-${width}.webp`;
export const imageSet = (key: string) => [320, 640, 1200].map((w) => `${imageUrl(key, w as 320)} ${w}w`).join(", ");
