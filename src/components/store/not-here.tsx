import Link from "@/components/link";
import { getGroups } from "@/server/cached";
import { GroupTiles } from "./group-tiles";
export async function NotHere() {
  const g = await getGroups();
  return <main className="wrap pt-4 lg:pt-5"><h1 className="h-page">This page is not here</h1><p className="mt-1.5 text-lg">It may have moved. Search above, choose a category, or tell us what you need.</p><div className="mt-3 flex flex-wrap gap-2.5"><Link href="/shop/" className="btn btn-red">Shop products</Link><Link href="/request-a-quote/" className="btn btn-soft">Ask for a price</Link></div>{g.length > 0 && <div className="mt-5"><GroupTiles groups={g} /></div>}</main>;
}
