import Link from "@/components/link";
import type { Group } from "@/server/cached";
import { Pic } from "../ui/pic";
const T = ["bg-sky", "bg-peach", "bg-mint", "bg-sand"];
/** Each group shown as one real product on a flat colour, with its name under it. */
export const GroupTiles = ({ groups }: { groups: Group[] }) => <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">{groups.map((g, i) => <li key={g.path} className={`rise ${i > 5 ? "max-sm:hidden" : ""}`}><Link href={`/product-category/${g.path}/`} className="tap lift block"><span className={`block aspect-square rounded-card p-3 lg:p-5 ${T[i % 4]}`}>{g.image && <Pic k={g.image} alt="" sizes="(max-width: 1023px) 30vw, 180px" className="size-full object-contain mix-blend-multiply" />}</span><span className="mt-2 block leading-tight font-medium">{g.name}</span><span className="text-sm text-mut">{g.count.toLocaleString("en-US")} products</span></Link></li>)}</ul>;
