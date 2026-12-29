"use client";
import { usePathname } from "next/navigation";
import { Dock } from "../ui/dock";
import { FileUp, House, LayoutGrid, ShoppingCart, Wrench } from "lucide-react";
import { useCart } from "./cart-store";
import { openMiniCart } from "./cart-motion";
const under = (p: string, h: string) => (h === "/" ? p === "/" : p.startsWith(h));
/** Phone navigation. Product, cart and checkout pages use this space for their own action. Cart replaces Contact here (contact stays in the header, footer and shop bar) so the cart count is always in reach and fly-to-cart always has a target. */
export function TabBar() {
  const p = usePathname(), n = useCart().reduce((s, x) => s + x.qty, 0); if (/^\/(product\/|cart|checkout)/.test(p)) return null;
  return <Dock label="Quick links" items={[{ label: "Home", href: "/", icon: House, on: p === "/" }, { label: "Shop", href: "/shop/", icon: LayoutGrid, on: /^\/(shop|product-|brand)/.test(p) }, { label: "Get quote", href: "/request-a-quote/", icon: FileUp, on: under(p, "/request-a-quote/"), main: true }, { label: "Services", href: "https://lockshield.ae", icon: Wrench, on: false } /* services live on the main site; this shop supplies equipment */, { label: "Cart", icon: ShoppingCart, on: false, badge: n, target: "dock", onClick: (e) => openMiniCart(e.currentTarget) }]} />;
}
