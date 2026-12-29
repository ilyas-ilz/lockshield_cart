import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { env, isLiveDomain } from "@/env";
import { Confirmer, Hints } from "@/components/ui/confirm";
import { Pwa } from "@/components/ui/pwa";
import "./globals.css";
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
export const metadata: Metadata = { metadataBase: new URL(env.SITE_URL), title: "Lock Shield Cart", applicationName: "Lock Shield Cart", appleWebApp: { capable: true, title: "Lock Shield", statusBarStyle: "default" }, formatDetection: { telephone: false }, ...(isLiveDomain ? {} : { robots: { index: false, follow: false } }) };
export const viewport: Viewport = { themeColor: "#ffffff", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-AE" className={geist.variable}><body>{children}<Pwa /><Confirmer /><Hints /></body></html>;
}
