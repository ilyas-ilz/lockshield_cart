import { Analytics } from "@/components/store/analytics";
import { Footer } from "@/components/store/footer";
import { env } from "@/env";
import { Header } from "@/components/store/header";
import { TabBar } from "@/components/store/tab-bar";
import { Track } from "@/components/store/track";
import { FlyCart } from "@/components/store/fly-cart";
import { CompareBar } from "@/components/store/compare-bits";
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col"><a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-full focus:bg-white focus:px-4 focus:py-2">Skip to content</a><Header /><div id="content" tabIndex={-1} className="flex-1 outline-none">{children}</div><Footer /><TabBar /><FlyCart /><CompareBar /><Track /><Analytics gaId={env.NEXT_PUBLIC_GA_ID} /></div>;
}
