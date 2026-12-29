import type { Metadata } from "next";
import { MessageCircle, Phone } from "lucide-react";
import { Sections } from "@/components/sections";
import { JsonLd } from "@/components/ui/json-ld";
import { showPhone, waLink } from "@/core/whatsapp-link";
import { getPage, getSettings } from "@/server/cached";
import { businessLd, pageMeta } from "@/server/seo";
export const revalidate = 3600;
export async function generateMetadata(): Promise<Metadata> { const p = (await getPage("home"))?.published; return { ...pageMeta({ title: p?.seo.title || "Lock Shield Cart", description: p?.seo.description, path: "/" }), ...(!p && { robots: { index: false } }) }; }
export default async function Home() {
  const [p, s] = await Promise.all([getPage("home"), getSettings()]); if (!p?.published) return <Opening whatsapp={s.whatsapp} phone={s.office || s.whatsapp} hours={s.hours} />;
  return <><Sections list={p.published.sections} title={p.title} reveal home /><JsonLd data={businessLd(s)} /></>;
}
/** Shown only until the shop is filled, so a new database never gives an error. */
const Opening = ({ whatsapp, phone, hours }: { whatsapp: string; phone: string; hours: string }) => <main className="wrap pt-2.5 lg:pt-3.5"><section className="rounded-card bg-red p-6 text-white lg:p-12"><h1 className="h-hero max-w-[18ch]">Our online shop opens soon</h1><p className="mt-4 max-w-[52ch] text-lg">Fire alarms, extinguishers and spares, delivered across the UAE. Tell us what you need now, and we send the price.</p><div className="mt-6 flex flex-wrap gap-2.5"><a href={waLink(whatsapp)} data-wa="opening" target="_blank" rel="noopener" className="btn btn-white min-h-12"><MessageCircle size={18} aria-hidden />Chat on WhatsApp</a><a href={`tel:${phone}`} className="btn btn-deep min-h-12"><Phone size={18} aria-hidden />{showPhone(phone)}</a></div><p className="mt-5">{hours}</p></section></main>;
