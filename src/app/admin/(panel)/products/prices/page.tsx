import { PriceFile } from "@/components/admin/price-file";
import { Pad, Panel, Top, Two } from "@/components/admin/ui";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Prices from a file" };
export default async function Prices() {
  await pageRole("catalogue");
  return <><Top title="Prices from a file" sub="Change many prices in Excel. You see every change before it is saved." /><Two side={<Panel title="How the file works"><Pad><ul className="grid list-disc gap-1.5 pl-5"><li>A product is found by its <strong>ID</strong> or its <strong>Part number</strong>.</li><li>An empty price changes nothing.</li><li>Write <strong>ask</strong> to remove a price. The shop then shows “Ask for price”.</li><li>In stock is <strong>yes</strong> or <strong>no</strong>.</li></ul><p className="mt-3 text-mut">Do you make your own list? <a href="/admin/product-template/" className="font-semibold text-blue hover:underline">Download an empty file</a> with the right columns.</p></Pad></Panel>}>
    <Panel title="1. Download your products"><Pad><p>This is the full list with the prices of today.</p><a href="/admin/export/?kind=products" className="btn btn-soft mt-3">Download the list</a></Pad></Panel>
    <Panel title="2. Change the prices in Excel"><Pad><p>Change the Price column. Rows you leave alone stay as they are. Then choose File, Save as, and the type “CSV UTF-8”.</p></Pad></Panel>
    <Panel title="3. Choose the changed file"><Pad><PriceFile /></Pad></Panel></Two></>;
}
