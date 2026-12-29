import { notFound } from "next/navigation";
import { DocSheet, phones } from "@/components/doc-sheet";
import { showPhone } from "@/core/whatsapp-link";
import { safeId } from "@/server/repos/crm";
import { invoices } from "@/server/repos/invoices";
import { orders, readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Print", robots: { index: false } };
export default async function Print({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params, _id = safeId(id), s = await readSettings(); if (!_id) notFound();
  if (kind === "order") { await pageRole("orders", "accounts"); const o = await orders().findOne({ _id }); if (!o) notFound(); return <DocSheet title="Order sheet" no={o.no} from={{ name: s.legalName || s.companyName, address: s.address, trn: s.trn, extra: phones(s.whatsapp, s.office) }} to={{ name: o.contact.company || o.contact.name, address: [o.contact.name !== o.contact.company ? o.contact.name : "", showPhone(o.contact.phone), o.contact.address, o.contact.emirate].filter(Boolean).join("\n"), trn: o.contact.trn }} dates={[["Order date", o.createdAt], ["Delivery", o.deliveryAt]]} lines={o.lines} delivery={o.totals.deliveryFils} vatBps={o.totals.vatBps ?? s.vatBps} vatIn={o.totals.pricesIncludeVat ?? s.pricesIncludeVat} notes={[o.contact.notes && `Note: ${o.contact.notes}`, "This is not a tax invoice."]} />; }
  if (kind !== "invoice") notFound(); await pageRole("accounts"); const v = await invoices().findOne({ _id }); if (!v) notFound(); const full = v.status !== "Draft";
  return <DocSheet title={v.creditOf ? "Tax Credit Note" : full ? "Tax Invoice" : "Invoice draft"} no={v.officialNo ?? v.no} from={{ name: v.seller.legalName, address: v.seller.address, trn: v.seller.trn, extra: phones(s.whatsapp, s.office) }} to={v.buyer} dates={[["Invoice date", v.invoiceDate], ["Supply date", v.supplyDate], ["Due", v.creditOf ? null : v.dueAt]]} lines={v.lines} vatBps={v.vatBps} vatIn={v.pricesIncludeVat} notes={[v.creditOf ? `Credits invoice ${v.creditOf}. Reason: ${v.creditReason}` : "", v.terms]} warn={full ? undefined : "Draft. This is not a tax invoice."} />;
}
