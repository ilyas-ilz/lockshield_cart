import { Download } from "lucide-react";
import { Bars, DayBars } from "@/components/admin/charts";
import { Pad, Panel, Tabs, Top } from "@/components/admin/ui";
import { wait } from "@/core/crm";
import { month, shiftMonth, ymOf } from "@/core/dates";
import { aed } from "@/core/money";
import { one } from "@/core/paging";
import { report } from "@/server/repos/reports";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Reports" };
const Fig = ({ l, v, sub }: { l: string; v: React.ReactNode; sub?: string }) => <div className="min-w-0 px-4 py-3"><p className="text-sm text-mut">{l}</p><p className="text-[1.375rem] leading-tight font-semibold break-words tabular-nums">{v}</p>{sub && <p className="mt-0.5 text-sm text-mut">{sub}</p>}</div>;
const pct = (won: number, n: number) => (n ? `${Math.round((won / n) * 100)}% won` : ""), Share = ({ l }: { l: { name: string; n: number; won: number }[] }) => <Bars rows={l.map((x) => ({ label: x.name, n: x.n, note: pct(x.won, x.n) }))} />;
export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr"); const r = await report(one(await searchParams).month), diff = r.total - r.before;
  return <><Top title="Reports" sub={`${r.label}, counted from ${r.total} ${r.total === 1 ? "enquiry" : "enquiries"}.`}><a href="/admin/export/?kind=leads" className="btn btn-soft"><Download size={18} aria-hidden />Excel list of enquiries</a></Top><Tabs label="Month" items={[0, -1, -2, -3, -4, -5].map((n) => { const ym = shiftMonth(ymOf(), n); return { l: month(ym).label, href: `/admin/reports/?month=${ym}`, on: r.ym === ym }; })} />
    <div className="cells mb-3"><Fig l="Enquiries" v={r.total} sub={`${diff === 0 ? "Same as" : `${Math.abs(diff)} ${diff > 0 ? "more" : "fewer"} than`} ${r.prev.label}`} /><Fig l="Won" v={r.won} sub={pct(r.won, r.total)} /><Fig l="Usual first reply" v={r.reply === null ? "None yet" : wait(new Date(Date.now() - r.reply * 60_000))} /><Fig l="Confirmed orders" v={aed(r.sales)} sub={`${r.orders} ${r.orders === 1 ? "order" : "orders"} received`} /><Fig l="WhatsApp button pressed" v={r.clicks.toLocaleString("en-US")} sub="We cannot see by whom" /></div>
    <div className="mosaic"><Panel title="Enquiries per day" className="span-3"><Pad><DayBars key={r.ym} days={r.days} unit="enquiries" /></Pad></Panel>
      <div className="col"><Panel title="How they contacted us"><Pad><Share l={r.sources} /></Pad></Panel><Panel title="Why customers did not buy"><Pad><Bars rows={r.lost.map((x) => ({ label: x.name, n: x.n }))} empty="No lost enquiries this month" /></Pad></Panel></div>
      <div className="col"><Panel title="Most ordered products"><Pad><Bars rows={r.products.map((x) => ({ label: x.name, n: x.n, note: `${x.n === 1 ? "order" : "orders"}, ${x.qty} pcs` }))} /></Pad></Panel></div>
      <div className="col"><Panel title="Where they came from"><Pad><Share l={r.origins} /></Pad></Panel><Panel title="Page they wrote from"><Pad><Share l={r.pages} /></Pad></Panel><Panel title="Searched, but not found"><Pad><Bars rows={r.searches.map((x) => ({ label: x.q, n: x.n }))} empty="Every search found something" />{r.searches.length > 0 && <p className="mt-3 text-sm text-mut">Counted since the start. Customers want these and you do not list them yet.</p>}</Pad></Panel></div></div></>;
}
