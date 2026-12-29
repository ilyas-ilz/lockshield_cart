import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Bell, Search } from "lucide-react";
import { PhoneTabs, SideNav } from "@/components/admin/nav";
import { Avatar } from "@/components/admin/ui";
import { Toaster } from "@/components/admin/act";
import { menuFor, tabsFor } from "@/core/access";
import { ROLE_NAMES } from "@/core/crm";
import { SignOut } from "@/components/admin/sign-out";
import { TitleSync } from "@/components/admin/title-sync";
import { navCounts } from "@/server/repos/counts";
import { pageRole } from "@/server/staff";
export const metadata: Metadata = { title: { default: "Admin", template: "%s | Lock Shield admin" }, robots: { index: false, follow: false }, manifest: "/admin.webmanifest", appleWebApp: { capable: true, title: "LSC staff", statusBarStyle: "default" } };
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await pageRole(), menu = menuFor(s.roles), c = await navCounts(s), role = s.roles.includes("admin") ? "Full access" : s.roles.map((r) => ROLE_NAMES[r]).join(", ");
  const me = <div className="flex min-h-12 shrink-0 items-center gap-2.5 overflow-hidden rounded-xl bg-white/65 px-2.5 py-2"><Avatar name={s.name} size={32} /><Link href="/admin/password/" title="Change your password" className="min-w-0 flex-1 text-sm leading-tight"><strong className="block truncate font-semibold">{s.name}</strong><span className="block truncate text-mut">{role}</span></Link><span className="shrink-0"><SignOut /></span></div>;
  return <div className="lg:grid lg:min-h-dvh lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:bg-[#f4f4f6] print:bg-white"><aside className="no-print sticky top-0 hidden h-dvh max-h-dvh w-[14.5rem] shrink-0 flex-col overflow-hidden border-r border-line/55 bg-[#f7f7f8] px-3 pt-3 pb-3 shadow-[8px_0_24px_-22px_rgb(15_16_19/.45)] lg:flex"><Link href="/admin/" className="flex min-h-10 shrink-0 items-center px-3 py-1"><Image src="/logo.png" alt="Lock Shield Cart admin" width={118} height={34} className="h-8 w-auto" /></Link><div className="my-2 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5 pb-1 [scrollbar-color:rgb(15_16_19/.18)_transparent] [scrollbar-width:thin]"><SideNav menu={menu} counts={c} /></div>{me}</aside>
    <div className="min-w-0 scroll-pb-36 pb-36 lg:flex lg:min-h-dvh lg:flex-col lg:scroll-pb-0 lg:py-2 lg:pr-2 lg:pl-2 lg:pb-2"><header className="no-print flex flex-wrap items-center gap-2.5 px-3 py-3 lg:flex-nowrap lg:px-1.5 lg:pt-0.5 lg:pb-2.5"><Link href="/admin/" className="lg:hidden"><Image src="/logo.png" alt="Lock Shield Cart admin" width={138} height={40} className="h-9 w-auto" /></Link><form action="/admin/search/" role="search" className="order-last flex w-full items-center gap-2.5 rounded-full bg-soft px-4 lg:order-none lg:w-auto lg:min-w-105 lg:bg-white"><Search size={17} aria-hidden className="text-mut" /><input name="q" type="search" aria-label="Search customers, orders, invoices" placeholder="Search customers, orders, invoices" className="h-11 min-w-0 flex-1 bg-transparent outline-none lg:h-10" /></form>
      <div className="ml-auto flex items-center gap-1.5"><Link href="/admin/notices/" aria-label={`Alerts, ${c.notices} unread`} className="relative grid size-11 place-items-center rounded-full hover:bg-white max-lg:bg-soft"><Bell size={19} aria-hidden />{c.notices > 0 && <span className="absolute top-0 right-0 min-w-4.5 rounded-full bg-red px-1 text-center text-[.6875rem] leading-4.5 font-semibold text-white">{c.notices > 99 ? "99+" : c.notices}</span>}</Link><span className="lg:hidden"><Avatar name={s.name} size={38} /></span></div></header><main className="min-w-0 flex-1 bg-white px-3 lg:rounded-card lg:px-3.5 lg:py-4"><div className="mx-auto max-w-[100rem]">{children}</div></main></div>
    <PhoneTabs tabs={tabsFor(s.roles)} menu={menu} counts={c}>{me}</PhoneTabs><Toaster /><TitleSync /></div>;
}
