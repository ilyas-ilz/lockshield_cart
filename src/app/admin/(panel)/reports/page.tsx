import { Download } from "lucide-react";
import { Bars, DayBars } from "@/components/admin/charts";
import { Pad, Panel, Tabs, Top } from "@/components/admin/ui";
import { wait } from "@/core/crm";
import { month, shiftMonth, ymOf } from "@/core/dates";
import { aed } from "@/core/money";
import { report } from "@/server/repos/reports";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Reports" };
const Fig = ({ l, v, sub }: { l: string; v: React.ReactNode; sub?: string }) => <div className="min-w-0 p-4 lg:px-4.5"><p>{l}</p><p className="mt-1.5 text-[clamp(1.35rem,2vw,1.85rem)] leading-tight font-semibold tracking-tight break-words">{v}</p>{sub && <p className="mt-1 text-sm text-mut">{sub}</p>}</div>;
export default async function Reports({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await pageRole("hr"); const r = await report((await searchParams).month), pct = (won: number, n: number) => (n ? `${Math.round((won / n) * 100)}% won` : ""), diff = r.total - r.before;
  return <><Top title="Reports" sub={`${r.label}. Every part is counted from the same ${r.total} leads.`}><a href="/admin/export/?kind=leads" className="btn btn-soft"><Download size={18} aria-hidden />All leads for Excel</a></Top><Tabs label="Month" items={[0, -1, -2, -3, -4, -5].map((n) => { const ym = shiftMonth(ymOf(), n); return { l: month(ym).label, href: `/admin/reports/?month=${ym}`, on: r.ym === ym }; })} />
    <div className="grid grid-cols-2 rounded-card border border-line lg:grid-cols-4"><Fig l="Leads" v={r.total} sub={`${diff === 0 ? "Same as" : `${Math.abs(diff)} ${diff > 0 ? "more" : "fewer"} than`} ${r.prev.label}`} /><Fig l="Won" v={r.won} sub={pct(r.won, r.total)} /><Fig l="Usual first reply" v={r.reply === null ? "None yet" : wait(new Date(Date.now() - r.reply * 60_000))} /><Fig l="Confirmed orders" v={aed(r.sales)} sub={`${r.orders} orders received`} /></div>
    <Panel title="Leads per day" className="mt-3.5"><Pad><DayBars key={r.ym} days={r.days} unit="leads" /></Pad></Panel>
    <div className="mt-3 grid items-start gap-3.5 lg:grid-cols-2 xl:grid-cols-3">{([["How they contacted us", r.sources], ["Where they came from", r.origins], ["Page they wrote from", r.pages]] as const).map(([t, l]) => <Panel key={t} title={t}><Pad><Bars rows={l.map((x) => ({ label: x.name, n: x.n, note: pct(x.won, x.n) }))} /></Pad></Panel>)}<Panel title="Most ordered products"><Pad><Bars rows={r.products.map((x) => ({ label: x.name, n: x.n, note: `${x.n === 1 ? "order" : "orders"}, ${x.qty} pcs` }))} /></Pad></Panel><Panel title="Why leads were lost"><Pad><Bars rows={r.lost.map((x) => ({ label: x.name, n: x.n }))} empty="No lost leads this month" /></Pad></Panel><Panel title="Searched, but not found"><Pad><Bars rows={r.searches.map((x) => ({ label: x.q, n: x.n }))} empty="Every search found something" /><p className="mt-4 text-sm text-mut">All time. Products customers want and you do not list yet.</p></Pad></Panel></div>
    <p className="mx-1.5 mt-3.5 text-sm text-mut">WhatsApp buttons were tapped {r.clicks.toLocaleString("en-US")} times this month. A tap does not say who the person was.</p></>;
}
