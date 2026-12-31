import { Avatar, Chip, Pad, Panel, RowLink, Table, Tabs, Top } from "@/components/admin/ui";
import { Bars } from "@/components/admin/charts";
import { ROLE_NAMES, wait } from "@/core/crm";
import { month, shiftMonth, ymOf } from "@/core/dates";
import { performance } from "@/server/repos/crm";
import { leads } from "@/server/repos/people";
import { STAGES } from "@/core/crm";
import { one } from "@/core/paging";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Team" };
const span = (m: number) => wait(new Date(Date.now() - m * 60_000));
export default async function Team({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await pageRole("hr"); const q = one(await searchParams), m = month(q.month), p = await performance(m.from, m.to), pick = p.rows.find((r) => r.id === q.who), stages = pick ? await leads().aggregate<{ _id: string; n: number }>([{ $match: { ownerId: pick.id, createdAt: { $gte: m.from, $lt: m.to } } }, { $group: { _id: "$stage", n: { $sum: 1 } } }]).toArray() : [], h = (o: Record<string, string>) => `/admin/team/?${new URLSearchParams({ month: m.ym, ...(q.who && { who: q.who }), ...o })}`;
  return <><Top title="Team" sub={`${m.label}: ${p.total} ${p.total === 1 ? "enquiry" : "enquiries"}, ${p.unassigned} without an owner.`} /><Tabs label="Month" items={[0, -1, -2, -3].map((n) => { const ym = shiftMonth(ymOf(), n); return { l: month(ym).label, href: h({ month: ym }), on: m.ym === ym }; })} />
    {pick && <Panel title={`Enquiries of ${pick.name}, ${m.label}`} className="mb-3" id="who"><Pad><Bars rows={STAGES.map((x) => ({ label: x, n: stages.find((y) => y._id === x)?.n ?? 0, href: `/admin/leads/?view=table&owner=${pick.id}&stage=${x}&month=${m.ym}` }))} /></Pad></Panel>}
    <Panel><Table cols={[{ h: "Person" }, { h: "Enquiries", r: true }, { h: "Won", r: true }, { h: "Lost", r: true }, { h: "Won, in %", r: true }, { h: "Usual reply", r: true }, { h: "Customers waiting", r: true }, { h: "Open tasks", r: true }]} rows={p.rows.map((r) => ({ key: r.id, cells: [<div key="a" className="flex items-center gap-3"><Avatar name={r.name} size={36} /><RowLink href={h({ who: r.id })} sub={r.roles.map((x) => ROLE_NAMES[x]).join(", ")}>{r.name}</RowLink>{r.off && <Chip t="On leave" k="a" />}</div>, r.assigned, r.won, r.lost, r.rate === null ? <span key="n" className="none text-mut">None</span> : `${r.rate}%`, r.reply === null ? <span key="n" className="none text-mut">None</span> : span(r.reply), r.waiting ? <span key="w" className="wrap-r inline-flex"><Chip t={String(r.waiting)} k="r" /></span> : 0, <span key="t">{r.tasksOpen}{r.tasksLate > 0 && <span className="font-semibold text-bad">, {r.tasksLate} late</span>}</span>] }))} /></Panel>
    <p className="mt-2.5 max-w-[80ch] text-[.9375rem] text-mut">Press a name to see how far the enquiries of that person are. An enquiry counts for the person who owns it now.</p></>;
}
