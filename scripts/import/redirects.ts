import { col } from "@/server/db";
import { tags } from "@/server/repos/catalog";
import { readFileSync } from "node:fs";
/** Old blog tag lists held a handful of posts each. Each one leads to the page that answers the same search. */
const PC = "/product-category/", FA = PC + "lock-shield-cart/", FF = PC + "fire-fighting/", TAGS: [RegExp, string][] = [[/flood/, "/blog/"], [/co2/, PC + "fire-extinguishers/class-b-e-c-carbon-dioxide-co2/"], [/dcp/, PC + "fire-extinguishers/class-a-b-c-e-dry-powder-abc/"], [/cable/, FA + "fire-alarm-and-emergency-lights-cables/"], [/emergency-light/, PC + "emergency-lights/"], [/pump-(contractor|rectification|supplier)|pumps-supplier-and/, "/services/fire-pump-works/"], [/non-ul/, FF + "fire-pumps/fire-pump-set/non-ul-fire-pump-set/"], [/ul-listed/, FF + "fire-pumps/fire-pump-set/ul-fire-pump-set/"], [/pump/, FF + "fire-pumps/"], [/battery/, PC + "battery/"], [/call-point/, FA + "manual-call-point/"], [/sounder/, FA + "sounders-beacons/"], [/detector/, FA + "fire-alarm-detectors/smoke-detectors/"], [/panel/, FA + "control-panels/"], [/fit-out/, "/services/fit-out-works/"], [/fm200/, PC + "special-sytem/fm-200-system/"], [/kitchen/, PC + "special-sytem/kitchen-hood-fire-suppression-system/"], [/door/, FF + "fire-rated-doors/"], [/cabinet/, FF + "fire-fighting-cabinets/"], [/hose/, FF + "fire-hose-reels-fire-hoses-hydrants/"], [/extinguisher-(stand|cover)/, FF + "fire-fighting-accessories/extinguisher-accessories/"], [/extinguisher/, PC + "fire-extinguishers/"], [/fre-alarm|fire-alarm/, FA], [/home/, "/blog/"], [/./, "/shop/"]];
/** Old addresses that no longer have a page of their own. */
export async function seedRedirects() {
  const list: [string, string][] = [["author/infolockshield-ae", "/about-us/"], ["author/shajas", "/about-us/"], ["category/blog", "/blog/"], ["category/uncategorized", "/blog/"], ["my-account", "/contact/"], ["wishlist", "/shop/"], ["order-tracking", "/contact/"], ["home", "/"], ["sitemap_index.xml", "/sitemap.xml"]];
  for (const t of await tags().find({ onlyProduct: { $ne: null } }).toArray()) list.push([`product-tag/${t._id}`, `/product/${t.onlyProduct}/`]);
  for (const l of readFileSync("data/raw/legacy-urls.txt", "utf8").split(/\r?\n/)) { const t = /^tag\/([^/]+)\/$/.exec(l)?.[1]; if (t) list.push([`tag/${t}`, TAGS.find(([r]) => r.test(t))![1]]); }
  await col<any>("redirects").bulkWrite(list.map(([f, to]) => ({ updateOne: { filter: { _id: f }, update: { $setOnInsert: { to, status: 301, at: new Date(), by: "Import" } }, upsert: true } })));
  return list.length;
}
