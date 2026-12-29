import { Avatar, Chip, Pad, Panel, RowLink, Table, Tabs, Top } from "@/components/admin/ui";
import { Bars } from "@/components/admin/charts";
import { ROLE_NAMES, wait } from "@/core/crm";
import { month, shiftMonth, ymOf } from "@/core/dates";
import { performance } from "@/server/repos/crm";
import { leads } from "@/server/repos/people";
import { STAGES } from "@/core/crm";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Team" };
const span = (m: number) => wait(new Date(Date.now() - m * 60_000));
export default async function Team({ searchParams }: { searchParams: Promise<{ month?: string; who?: string }> }) {
  await pageRole("hr"); const q = await searchParams, m = month(q.month), p = await performance(m.from, m.to), one = p.rows.find((r) => r.id === q.who), stages = one ? await leads().aggregate<{ _id: string; n: number }>([{ $match: { ownerId: one.id, createdAt: { $gte: m.from, $lt: m.to } } }, { $group: { _id: "$stage", n: { $sum: 1 } } }]).toArray() : [], h = (o: Record<string, string>) => `/admin/team/?${new URLSearchParams({ month: m.ym, ...(q.who && { who: q.who }), ...o })}`;
  return <><Top title="Team" sub={`${m.label}: ${p.total} ${p.total === 1 ? "lead" : "leads"}, ${p.unassigned} without an owner.`} /><Tabs label="Month" items={[0, -1, -2, -3].map((n) => { const ym = shiftMonth(ymOf(), n); return { l: month(ym).label, href: h({ month: ym }), on: m.ym === ym }; })} />
    <Panel><Table cols={[{ h: "Staff" }, { h: "Leads", r: true }, { h: "Won", r: true }, { h: "Lost", r: true }, { h: "Won rate", r: true }, { h: "Usual reply", r: true }, { h: "Waiting now", r: true }, { h: "Open tasks", r: true }]} rows={p.rows.map((r) => ({ key: r.id, cells: [<div key="a" className="flex items-center gap-3"><Avatar name={r.name} size={36} /><RowLink href={h({ who: r.id })} sub={r.roles.map((x) => ROLE_NAMES[x]).join(", ")}>{r.name}</RowLink>{r.off && <Chip t="Off" />}</div>, r.assigned, r.won, r.lost, r.rate === null ? "" : `${r.rate}%`, r.reply === null ? "" : span(r.reply), r.waiting ? <Chip key="w" t={String(r.waiting)} k="r" /> : 0, <span key="t">{r.tasksOpen}{r.tasksLate > 0 && <span className="text-bad">, {r.tasksLate} late</span>}</span>] }))} /></Panel>
    {one && <Panel title={`${one.name}, ${m.label}`} className="mt-3.5 max-w-xl" id="who"><Pad><Bars rows={STAGES.map((x) => ({ label: x, n: stages.find((y) => y._id === x)?.n ?? 0, href: `/admin/leads/?view=table&owner=${one.id}&stage=${x}&month=${m.ym}` }))} /></Pad></Panel>}<p className="mx-1.5 mt-3.5 text-sm text-mut">Won rate and leads count every lead received in the month that this person owns now. Usual reply is the middle value, so one very late answer does not change it much.</p></>;
}
