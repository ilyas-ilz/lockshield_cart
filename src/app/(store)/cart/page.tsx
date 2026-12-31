import { CartPage } from "@/components/store/cart-page";
import { GroupTiles } from "@/components/store/group-tiles";
import { env } from "@/env";
import { getGroups } from "@/server/cached";
export const metadata = { title: "Your cart | Lock Shield Cart", robots: { index: false, follow: true } };
export default async function Cart() { return <main className="wrap pt-3 lg:pt-3.5"><h1 className="h-page">Your cart</h1><CartPage siteKey={env.TURNSTILE_SITE_KEY} start={<section className="sec"><h2 className="h-title mb-3">Start with a category</h2><GroupTiles groups={await getGroups()} /></section>} /></main>; }
