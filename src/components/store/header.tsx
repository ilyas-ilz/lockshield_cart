import Image from "next/image";
import Link from "@/components/link";
import { MessageCircle, Phone } from "lucide-react";
import { getGroups, getSettings } from "@/server/cached";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { CartLink } from "./cart-bits";
import { SearchBox } from "./search-box";
import { ShopBar } from "./shop-bar";
export async function Header() {
  const [s, groups] = await Promise.all([getSettings(), getGroups()]), call = s.office || s.whatsapp;
  return <header>{s.announcement && <p className="bg-redt px-4 py-1.5 text-center text-sm font-medium text-deep">{s.announcement}</p>}
    {/* Narrow phones: logo + call + WhatsApp + cart (plus its count badge) is wider than
        a 320-380px row, so the cart wrapped onto its own line. The logo steps down and
        the call icon (WhatsApp and the footer still carry the number) drops out under
        380px, keeping one row at every width. */}
    <div className="wrap flex flex-wrap items-center gap-x-1.5 gap-y-2.5 py-2.5 sm:gap-x-2 lg:gap-x-5"><Link href="/" aria-label="Lock Shield Cart home" className="mr-auto shrink-0 lg:mr-0"><Image src="/logo.png" alt="Lock Shield Cart" width={150} height={44} className="h-9 w-auto sm:h-10 lg:h-12" /></Link><SearchBox />
      <a href={`tel:${call}`} className="press flex min-h-11 items-center gap-2.5 rounded-full font-medium hover:text-red max-xl:size-11 max-xl:justify-center max-xl:bg-soft max-[380px]:hidden"  aria-label={`Call ${showPhone(call)}`}><Phone size={19} aria-hidden /><span className="whitespace-nowrap max-xl:hidden">{showPhone(call)}</span></a><a href={waLink(s.whatsapp)} data-wa="header" target="_blank" rel="noopener" className="press flex min-h-11 items-center gap-2 rounded-full bg-greent px-2.5 font-medium text-green hover:bg-[#c3ecd5] sm:px-3 lg:px-4"><MessageCircle size={20} aria-hidden /><span className="max-lg:sr-only">WhatsApp</span></a><CartLink /></div>
    <ShopBar groups={groups} links={s.headerMenu.filter((l) => l.href !== "/shop/")} /></header>;
}
