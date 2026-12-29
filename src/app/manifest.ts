import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  const icon = (n: string, s: number, purpose: "any" | "maskable" = "any") => ({ src: `/pwa/${n}.png`, sizes: `${s}x${s}`, type: "image/png", purpose });
  return { id: "/", name: "Lock Shield Cart", short_name: "Lock Shield", description: "Fire alarms, extinguishers and fire-fighting equipment in the UAE. Order here, confirm on WhatsApp.", start_url: "/?utm_source=app", scope: "/", display: "standalone", orientation: "portrait-primary", background_color: "#ffffff", theme_color: "#ffffff", lang: "en-AE", dir: "ltr", categories: ["shopping", "business"],
    icons: [icon("icon-192", 192), icon("icon-512", 512), icon("icon-maskable", 512, "maskable")],
    shortcuts: [{ name: "Shop products", short_name: "Shop", url: "/shop/" }, { name: "Send a list for a price", short_name: "Get a price", url: "/request-a-quote/" }, { name: "Your cart", short_name: "Cart", url: "/cart/" }].map((s) => ({ ...s, icons: [{ src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" }] })),
    screenshots: [{ src: "/pwa/shot-home.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Home" }, { src: "/pwa/shot-list.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Fire extinguishers" }, { src: "/pwa/shot-wide.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "Home on a computer" }] };
}
