import Link from "@/components/link";
import { ActForm } from "@/components/admin/act";
import { LineEditor } from "@/components/admin/line-editor";
import { PickCustomer } from "@/components/admin/pick-customer";
import { SaleLine } from "@/components/admin/sale-line";
import { Foot, Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { newQuote } from "@/server/actions/sales";
import { safeId } from "@/server/repos/crm";
import { journey } from "@/server/repos/journey";
import { orders, readSettings } from "@/server/repos/orders";
import { customers, leads } from "@/server/repos/people";
import { QUOTE_TERMS } from "@/server/repos/quotes";
import { pageRole } from "@/server/staff";
import { one } from "@/core/paging";
export const metadata = { title: "New quotation" };
export default async function NewQuote({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole("hr", "sales", "orders"), p = one(await searchParams), lid = safeId(p.lead ?? ""), lead = lid ? await leads().findOne({ _id: lid, ...(s.own && { ownerId: s.id }) }) : null, cid = lead?.customerId ?? safeId(p.customer ?? ""), c = cid && (!s.own || lead || (await leads().findOne({ customerId: cid, ownerId: s.id }, { projection: { _id: 1 } }))) ? await customers().findOne({ _id: cid }) : null, [set, o] = await Promise.all([readSettings(), lead?.orderId ? orders().findOne({ _id: lead.orderId }) : null]), steps = lead && (await journey(s, "quotation", { lead }));
  if (!c) return <><Top title="New quotation" sub="First choose who it is for." /><Panel className="max-w-3xl !overflow-visible pt-4"><Pad><PickCustomer to="/admin/quotes/new/?customer=" /><p className="mt-4 text-mut">Not in the list? {s.roles.some((r) => r === "admin" || r === "hr" || r === "sales") ? <><Link href="/admin/leads/new/" className="font-medium text-ink underline">Add an enquiry</Link> first. The customer is made with it.</> : "Ask sales to add an enquiry first."}</p></Pad></Panel></>;
  return <><Top title="New quotation" sub={<>For {c.company || c.name}{lead && `. They asked for: ${lead.summary}`}</>} />{steps && <SaleLine steps={steps} />}<ActForm action={newQuote.bind(null, String(c._id), lead ? String(lead._id) : null)} className="stack"><Panel title="Items" className="!overflow-visible"><LineEditor lines={o?.lines ?? []} vatBps={set.vatBps} vatIn={set.pricesIncludeVat} /></Panel><Panel title="Terms"><Pad className="grid gap-4 md:grid-cols-[10rem_1fr]"><Field name="days" label="Valid for days" inputMode="numeric" defaultValue="14" /><Field name="terms" label="Terms" area defaultValue={QUOTE_TERMS} /></Pad></Panel><Foot><button className="btn btn-red">Save quotation</button></Foot></ActForm></>;
}
