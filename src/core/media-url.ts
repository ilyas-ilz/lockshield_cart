const BASE = (process.env.MEDIA_BASE_URL || process.env.R2_PUBLIC_URL || "/media").replace(/\/$/, "");
/** No dots in a row, so a name can never climb to another folder. */
export const SAFE_KEY = /^(public|private)\/(?!.*\.\.)[a-z0-9][a-z0-9/_.-]*$/;
/** Most photos one product may have. Enforced in the admin form and again on save. */
export const MAX_PRODUCT_PHOTOS = 12;
/** Address of one stored size. Keys start with "public/". */
export const imageUrl = (key: string, width: 320 | 640 | 1200 = 640) => `${BASE}/${key}-${width}.webp`;
export const imageSet = (key: string) => [320, 640, 1200].map((w) => `${imageUrl(key, w as 320)} ${w}w`).join(", ");
