import type { NextConfig } from "next";
import { csp } from "./src/core/csp";

const https = /^https:\/\//.test(process.env.SITE_URL ?? ""), policy = csp({ dev: process.env.NODE_ENV === "development", https, media: process.env.NEXT_PUBLIC_MEDIA_BASE_URL || process.env.MEDIA_BASE_URL || process.env.R2_PUBLIC_URL, storage: process.env.R2_ENDPOINT, ga: !!process.env.NEXT_PUBLIC_GA_ID });

const config: NextConfig = {
  distDir: process.env.CHECK_DIST || ".next", // test copies keep their own saved pages
  trailingSlash: true,
  skipTrailingSlashRedirect: true, // src/proxy.ts does this together with old addresses, in one step
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  serverExternalPackages: ["mongodb", "sharp", "nodemailer"], // SMTP uses Node net/tls directly
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }] : []),
        ],
      },
      // Staff pages and previews get their own, stricter policy in src/proxy.ts.
      { source: "/((?!admin(?:/|$)|preview(?:/|$)).*)", headers: [{ key: "Content-Security-Policy", value: policy }] },
      // Filtered lists hold nothing personal: Vercel keeps each one for a minute, then renews it in the background. Searches always reach the server, because they are counted.
      { source: "/shop/", missing: [{ type: "query", key: "q" }], headers: [{ key: "CDN-Cache-Control", value: "max-age=60, stale-while-revalidate=300" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};
export default config;
