import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/components/link";
import { Bell, Search } from "lucide-react";
import "../admin.css";
import { NewMenu, PhoneTabs, SideNav, Where } from "@/components/admin/nav";
import { Avatar } from "@/components/admin/ui";
import { Toaster } from "@/components/admin/act";
import { menuFor, newFor, tabsFor } from "@/core/access";
import { ROLE_NAMES } from "@/core/crm";
import { SignOut } from "@/components/admin/sign-out";
import { TitleSync } from "@/components/admin/title-sync";
import { navCounts } from "@/server/repos/counts";
import { pageRole } from "@/server/staff";
export const metadata: Metadata = { title: { default: "Admin", template: "%s | Lock Shield admin" }, robots: { index: false, follow: false }, manifest: "/admin.webmanifest", appleWebApp: { capable: true, title: "LSC staff", statusBarStyle: "default" } };
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await pageRole(), menu = menuFor(s.roles), c = await navCounts(s), role = s.roles.includes("admin") ? "Full access" : s.roles.map((r) => ROLE_NAMES[r]).join(", ");
  const me = <Link href="/admin/account/" title="My account" className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-lg px-2 text-left text-sm leading-tight hover:bg-soft"><Avatar name={s.name} size={32} /><span className="min-w-0"><strong className="block truncate font-semibold">{s.name}</strong><span className="block truncate text-mut">{role}</span></span></Link>;
  return <div className="adm lg:grid lg:min-h-dvh lg:grid-cols-[13.5rem_minmax(0,1fr)]">
    <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r border-line bg-white lg:flex"><Link href="/admin/" className="flex h-16 shrink-0 items-center px-5"><Image src="/logo.png" alt="Lock Shield Cart admin" width={138} height={40} className="h-9 w-auto" /></Link><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pt-1 pb-4 [scrollbar-width:thin]"><SideNav menu={menu} counts={c} /></div></aside>
    <div className="min-w-0 scroll-pb-36 pb-28 lg:pb-8">
      <header className="no-print z-40 flex flex-wrap items-center gap-x-2 gap-y-2.5 border-b border-line bg-white px-3 py-2.5 lg:sticky lg:top-0 lg:h-16 lg:flex-nowrap lg:px-6 lg:py-0"><Link href="/admin/" className="mr-auto lg:hidden"><Image src="/logo.png" alt="Lock Shield Cart admin" width={138} height={40} className="h-9 w-auto" /></Link>
        <form action="/admin/search/" role="search" className="search-box order-last w-full lg:order-none lg:mr-auto lg:max-w-md"><Search size={18} aria-hidden className="text-mut" /><input name="q" type="search" aria-label="Find a customer, order or invoice" placeholder="Find a customer, order or invoice" /></form>
        <NewMenu items={newFor(s.roles)} />
        <Link href="/admin/notices/" aria-label={c.notices ? `Alerts, ${c.notices} unread` : "Alerts"} title="Alerts" className="relative grid size-11 shrink-0 place-items-center rounded-lg hover:bg-soft"><Bell size={20} aria-hidden />{c.notices > 0 && <span className="absolute top-0.5 right-0 min-w-5 rounded-md bg-red px-1 text-center text-xs leading-5 font-semibold text-white">{c.notices > 99 ? "99+" : c.notices}</span>}</Link>
        <div className="hidden min-w-0 items-center lg:flex">{me}<SignOut /></div></header>
      <main className="mx-auto max-w-[96rem] px-3 pt-4 lg:px-6 lg:pt-5"><Where menu={menu} counts={c} />{children}</main></div>
    <PhoneTabs tabs={tabsFor(s.roles)} menu={menu} counts={c}><div className="flex items-center justify-between gap-2 rounded-lg bg-white p-1.5">{me}<SignOut /></div></PhoneTabs><Toaster /><TitleSync /></div>;
}
