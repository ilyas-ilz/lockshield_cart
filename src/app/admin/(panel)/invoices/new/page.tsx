import { ActForm } from "@/components/admin/act";
import { PickInvoiceCustomer } from "@/components/admin/pick-invoice-customer";
import { Pad, Panel, Top, Two } from "@/components/admin/ui";
import { NextSteps } from "@/components/admin/next-steps";
import { newInvoice } from "@/server/actions/sales";
import { pageRole } from "@/server/staff";
export const metadata = { title: "New invoice" };
export default async function NewInvoice() { const s = await pageRole("accounts"); return <><Top title="New invoice" sub="For a sale without an order. If there is an order, open it and press “Prepare invoice”, so nothing is typed twice." /><Two side={<NextSteps s={s} />}><Panel title="Who is it for?" className="!overflow-visible"><Pad><ActForm action={newInvoice} className="grid gap-4"><PickInvoiceCustomer /></ActForm></Pad></Panel></Two></>; }
