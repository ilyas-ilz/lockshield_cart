/** Which places a page may load from. Anything else is blocked by the browser, even if bad code ever got into a page. */
export type CspFor = { nonce?: string; dev?: boolean; https?: boolean; media?: string; storage?: string; /** Google Analytics is switched on. */ ga?: boolean };
const TURNSTILE = "https://challenges.cloudflare.com";
const origin = (u?: string) => { try { return u && /^https:\/\//.test(u) ? new URL(u).origin : ""; } catch { return ""; } };
/** Browsers upload files straight to the storage address, with the bucket name in front of it. */
const buckets = (u?: string) => { const o = origin(u); return o ? `${o} ${o.replace("https://", "https://*.")}` : ""; };
/** With a nonce, only scripts the server marked run (staff pages). Shop pages are stored and shared, so they cannot carry one. */
export function csp(o: CspFor = {}) {
  const l = (...x: (string | false | undefined)[]) => x.filter(Boolean).join(" ");
  return [
    "default-src 'self'",
    l("script-src 'self'", o.nonce ? `'nonce-${o.nonce}'` : "'unsafe-inline'", !o.nonce && TURNSTILE, !o.nonce && o.ga && "https://www.googletagmanager.com", o.dev && "'unsafe-eval'"),
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'",
    l("img-src 'self' data: blob:", origin(o.media), !o.nonce && o.ga && "https://*.google-analytics.com https://www.googletagmanager.com"),
    "font-src 'self'",
    l("connect-src 'self'", buckets(o.storage), !o.nonce && o.ga && "https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com", o.dev && "ws:"),
    l("frame-src 'self'", !o.nonce && TURNSTILE),
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    o.https && "upgrade-insecure-requests",
  ].filter(Boolean).join("; ");
}
