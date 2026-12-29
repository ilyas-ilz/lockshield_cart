import Link from "next/link";
import { ActForm } from "@/components/admin/act";
import { LineEditor } from "@/components/admin/line-editor";
import { PickCustomer } from "@/components/admin/pick-customer";
import { Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { newQuote } from "@/server/actions/sales";
import { safeId } from "@/server/repos/crm";
import { orders, readSettings } from "@/server/repos/orders";
import { customers, leads } from "@/server/repos/people";
import { QUOTE_TERMS } from "@/server/repos/quotes";
import { pageRole } from "@/server/staff";
export const metadata = { title: "New quotation" };
export default async function NewQuote({ searchParams }: { searchParams: Promise<{ lead?: string; customer?: string }> }) {
  const s = await pageRole("hr", "sales", "orders"), p = await searchParams, lid = safeId(p.lead ?? ""), lead = lid ? await leads().findOne({ _id: lid, ...(s.own && { ownerId: s.id }) }) : null, cid = lead?.customerId ?? safeId(p.customer ?? ""), c = cid && (!s.own || lead || (await leads().findOne({ customerId: cid, ownerId: s.id }, { projection: { _id: 1 } }))) ? await customers().findOne({ _id: cid }) : null, [set, o] = await Promise.all([readSettings(), lead?.orderId ? orders().findOne({ _id: lead.orderId }) : null]);
  if (!c) return <><Top title="New quotation" sub="Choose who it is for." /><Panel className="max-w-2xl !overflow-visible pt-5.5"><Pad><PickCustomer to="/admin/quotes/new/?customer=" /><p className="mt-4 text-mut">Not in the list? <Link href="/admin/leads/new/" className="font-medium text-ink underline">Add a lead</Link> first.</p></Pad></Panel></>;
  return <><Top title="New quotation" sub={<>For {c.company || c.name}{lead && `. They asked for: ${lead.summary}`}</>} /><ActForm action={newQuote.bind(null, String(c._id), lead ? String(lead._id) : null)} className="flex flex-col gap-3"><Panel title="Items" className="!overflow-visible"><LineEditor lines={o?.lines ?? []} vatBps={set.vatBps} vatIn={set.pricesIncludeVat} /></Panel><Panel title="Terms"><Pad className="grid gap-4 md:grid-cols-[12rem_1fr]"><Field name="days" label="Valid for days" inputMode="numeric" defaultValue="14" /><Field name="terms" label="Terms" area defaultValue={QUOTE_TERMS} /></Pad></Panel><button className="btn btn-red self-start">Save quotation</button></ActForm></>;
}
