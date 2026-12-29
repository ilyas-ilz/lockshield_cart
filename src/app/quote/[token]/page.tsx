import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { DocSheet, phones } from "@/components/doc-sheet";
import { waLink } from "@/core/whatsapp-link";
import { readSettings } from "@/server/repos/orders";
import { quotes } from "@/server/repos/quotes";
export const metadata = { title: "Quotation | Lock Shield Cart", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function PublicQuote({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params; if (!/^[\w-]{20,40}$/.test(token)) notFound(); const [q, s] = await Promise.all([quotes().findOne({ token }), readSettings()]); if (!q || q.status === "Draft" || q.status === "Declined" || !s.legalName || !s.trn) notFound(); const old = q.validUntil < new Date() && q.status !== "Accepted";
  return <><DocSheet title="Quotation" no={q.revision > 1 ? `${q.no}, revision ${q.revision}` : q.no} from={{ name: s.legalName, address: s.address, trn: s.trn, extra: phones(s.whatsapp, s.office) }} to={{ name: q.contact.company || q.contact.name, address: [q.contact.address, q.contact.emirate].filter(Boolean).join(", "), trn: q.contact.trn }} dates={[["Date", q.updatedAt], ["Valid until", q.validUntil]]} lines={q.lines} delivery={q.totals.deliveryFils} vatBps={q.totals.vatBps ?? s.vatBps} vatIn={q.totals.pricesIncludeVat ?? s.pricesIncludeVat} notes={[q.terms, "This quotation is not a tax invoice."]} warn={old ? "This quotation has expired. Ask us for a new one." : undefined} /><p className="no-print pb-10 text-center"><a href={waLink(s.whatsapp, old ? `Hello, quotation ${q.no} has expired. Please send me a new one.` : `Hello, I would like to accept quotation ${q.no}.`)} data-wa="quote" className="btn btn-wa min-h-13 text-base"><MessageCircle size={19} aria-hidden />{old ? "Ask for a new quotation" : "Accept on WhatsApp"}</a></p></>;
}
