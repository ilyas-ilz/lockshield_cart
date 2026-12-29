import { ActForm } from "@/components/admin/act";
import { Connections } from "@/components/admin/connections";
import { Readiness } from "@/components/admin/readiness";
import { Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { amount } from "@/core/money";
import { saveSettings } from "@/server/actions/manage";
import { deleteContactField, saveContactField, saveCrmStages } from "@/server/actions/crm-contacts";
import { readSettings } from "@/server/repos/orders";
import { pageRole } from "@/server/staff";
import { ModernSelect } from "@/components/admin/modern-select";
export const metadata = { title: "Settings" };
const Box = ({ name, label, on, note }: { name: string; label: string; on: boolean; note?: string }) => <label className="press flex min-h-12 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-soft p-3.5 font-medium transition-colors hover:bg-[#e2e4e9] has-[:checked]:border-[#0b5c3c] has-[:checked]:bg-greent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"><input type="checkbox" name={name} defaultChecked={on} className="check mt-0.5 size-5 shrink-0" /><span>{label}{note && <span className="block text-sm font-normal text-mut">{note}</span>}</span></label>;
const FIELD_TYPES = [{ value: "text", label: "Text" }, { value: "number", label: "Number" }, { value: "date", label: "Date" }, { value: "select", label: "Choice list", hint: "Choices below" }];
const lines = (l: { label: string; href: string }[]) => l.map((x) => `${x.label} | ${x.href}`).join("\n");
export default async function SettingsPage() {
  await pageRole("admin"); const s = await readSettings(), f = (k: "company" | "money" | "leads" | "site") => saveSettings.bind(null, k);
  return <><Top title="Settings" sub="Changes show on the website as soon as you save." /><div className="grid items-start gap-3 xl:grid-cols-2">
    <Readiness />
    <Panel title="Company" id="company"><Pad><ActForm action={f("company")} className="grid gap-4 sm:grid-cols-2"><Field name="companyName" label="Shop name" defaultValue={s.companyName} required /><Field name="legalName" label="Legal name on the trade licence" defaultValue={s.legalName} hint="Needed before any tax invoice" /><Field name="trn" label="Tax registration number" inputMode="numeric" defaultValue={s.trn} hint="15 digits" /><Field name="email" label="Email" type="email" defaultValue={s.email} /><Field name="whatsapp" label="WhatsApp for orders" type="tel" defaultValue={s.whatsapp} hint="Website buttons open this number" required /><Field name="phone2" label="Second mobile" type="tel" defaultValue={s.phone2} /><Field name="office" label="Office phone" type="tel" defaultValue={s.office} /><Field name="hours" label="Opening hours" defaultValue={s.hours} /><Field name="address" label="Address" defaultValue={s.address} className="sm:col-span-2" /><Field name="mapUrl" label="Google Maps link" type="url" defaultValue={s.mapUrl} className="sm:col-span-2" /><Field name="bankDetails" label="Bank details on invoices and quotations" area defaultValue={s.bankDetails} className="sm:col-span-2" /><button className="btn btn-red justify-self-start">Save company</button></ActForm></Pad></Panel>
    <div className="flex flex-col gap-3"><Panel title="VAT, profit and delivery" id="money"><Pad><ActForm action={f("money")} className="grid gap-4 sm:grid-cols-2"><Field name="vat" label="Default VAT percent" type="number" step="0.01" min={0} max={100} defaultValue={String(s.vatBps / 100)} hint="Used on every product unless that product has its own VAT" /><div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Default prices on the website</span><ModernSelect ariaLabel="Default prices on the website" name="pricesIncludeVat" defaultValue={s.pricesIncludeVat ? "yes" : "no"} className="block min-w-0" buttonClassName="w-full" options={[{ value: "no", label: "VAT is added on top" }, { value: "yes", label: "VAT is already inside" }]} /></div><Field name="defaultMargin" label="Default profit on cost (%)" type="number" step="0.01" min={0} max={1000} defaultValue={String((s.defaultMarginBps ?? 2500) / 100)} hint="Cost AED 100 at 25% sells for AED 125. Staff can change it per product." /><Field name="free" label="Free delivery from (AED)" inputMode="decimal" defaultValue={amount(s.freeDeliveryFromFils)} /><Field name="delivery" label="Delivery below that (AED)" inputMode="decimal" defaultValue={s.deliveryFils === null ? "" : amount(s.deliveryFils)} hint="Empty means: confirmed with the order" /><div className="sm:col-span-2"><Box name="vatConfirmed" label="Our accountant confirmed these VAT settings" on={s.vatConfirmed} /></div><button className="btn btn-red justify-self-start">Save VAT, profit and delivery</button></ActForm></Pad></Panel>
      <Panel title="Leads"><Pad><ActForm action={f("leads")} className="grid gap-4 sm:grid-cols-2"><Field name="replyMinutes" label="Alert after (minutes)" type="number" min={5} defaultValue={String(s.replyMinutes)} hint="No reply yet, during shop hours" /><Field name="returnMinutes" label="Back to the lead desk after (minutes)" type="number" min={0} defaultValue={String(s.returnMinutes)} hint="0 switches this off" /><div className="sm:col-span-2"><Box name="autoShare" label="Share new leads automatically" note="Each lead goes to the salesperson with the fewest open leads. Off means HR assigns every lead." on={s.autoShare} /></div><button className="btn btn-red justify-self-start">Save leads</button></ActForm></Pad></Panel>
      <Connections /></div>
    <Panel title="Menus and small texts" className="xl:col-span-2" id="menus"><Pad><ActForm action={f("site")} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Field name="announcement" label="Notice above the menu" optional defaultValue={s.announcement} hint="Empty hides it" /><Field name="footerTitle" label="Footer heading" defaultValue={s.footerTitle} className="xl:col-span-2" /><Field name="headerMenu" label="Top menu" area defaultValue={lines(s.headerMenu)} hint="One link per line: Name | /address/" /><Field name="productPoints" label="Points on product pages" area defaultValue={s.productPoints.join("\n")} hint="One per line, up to five" className="xl:col-span-2" />{[0, 1, 2].map((i) => <div key={i} className="grid content-start gap-3 rounded-2xl bg-soft p-4"><Field name={`title${i}`} label={`Footer list ${i + 1}`} defaultValue={s.footerMenus[i]?.title ?? ""} /><Field name={`links${i}`} label="Links" area defaultValue={lines(s.footerMenus[i]?.links ?? [])} /></div>)}<button className="btn btn-red justify-self-start">Save menus</button></ActForm></Pad></Panel>
    <Panel title="CRM pipeline and customer fields" id="crm" className="shadow-[0_16px_40px_-24px_rgb(15_16_19/.35)] xl:col-span-2"><Pad><div className="grid items-start gap-6 lg:grid-cols-2">
      <ActForm action={saveCrmStages} className="grid gap-3.5">
        <Field name="stages" label="Extra pipeline stages" area optional defaultValue={(s.crmStages ?? []).join("\n")} hint="One per line, up to 12, such as Qualified, Site visit or Negotiation. Add Qualified here if the team wants that column. These are board labels only: reports still use New, Contacted, Quoted, Won and Lost."  />
        <button className="btn btn-red justify-self-start">Save stages</button>
      </ActForm>
      <div className="grid gap-4">
        {(s.contactFields ?? []).map((d) => <ActForm key={d.key} action={saveContactField} className="grid gap-3.5 rounded-3xl border border-line bg-soft p-4 shadow-sm transition-shadow hover:shadow-[0_14px_32px_-20px_rgb(15_16_19/.4)]">
          <input type="hidden" name="originalKey" value={d.key} />
          <Field name="label" label={`Field name (CSV column: ${d.key})`} defaultValue={d.label} required />
          <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Type</span><ModernSelect ariaLabel="Type" name="type" defaultValue={d.type} className="block min-w-0" buttonClassName="w-full" options={FIELD_TYPES} /></div>
          <Field name="options" label="Choices" optional defaultValue={(d.options ?? []).join(", ")} hint="Choice list only, separated by commas" />
          <span className="flex flex-wrap gap-2"><button className="btn btn-soft">Save field</button></span>
        </ActForm>)}
        {(s.contactFields ?? []).map((d) => <ActForm key={"del" + d.key} action={deleteContactField} ask={{ title: `Remove the ${d.label} field?`, text: "Its saved values are removed from every customer. This cannot be undone.", yes: "Remove field", danger: true }} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white px-3.5 py-2">
          <input type="hidden" name="key" value={d.key} /><span className="text-sm text-mut">Remove {d.label} ({d.key})</span><button className="btn btn-soft">Remove</button>
        </ActForm>)}
        <ActForm action={saveContactField} className="grid gap-3.5 rounded-3xl border border-line bg-white p-4 shadow-[0_10px_30px_-18px_rgb(15_16_19/.35)]">
          <Field name="label" label="New field name" placeholder="AMC expiry" hint="Its CSV column name is made from this name" />
          <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Type</span><ModernSelect ariaLabel="New field type" name="type" defaultValue="text" className="block min-w-0" buttonClassName="w-full" options={FIELD_TYPES} /></div>
          <Field name="options" label="Choices" optional hint="Choice list only, separated by commas" />
          <button className="btn btn-red justify-self-start">Add field</button>
        </ActForm>
      </div>
    </div></Pad></Panel></div></>;
}
