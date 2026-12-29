import { Check } from "lucide-react";
import { ActForm } from "@/components/admin/act";
import { RoleBoxes } from "@/components/admin/role-boxes";
import { Avatar, Chip, Pad, Panel, RowLink, Table, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { NAV } from "@/core/access";
import { ROLES, ROLE_NAMES } from "@/core/crm";
import { addStaff } from "@/server/actions/manage";
import { listStaff } from "@/server/repos/people";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Staff and roles" };
export default async function StaffPage() {
  await pageRole("admin"); const l = await listStaff(true);
  return <><Top title="Staff and roles" sub="One person can have more than one role." /><div className="grid items-start gap-3 xl:grid-cols-[1.25fr_1fr]"><Panel title="People"><Table cols={[{ h: "Name" }, { h: "Roles", bare: true }, { h: "Status", side: true }]} rows={l.map((s) => ({ key: s.id, cells: [<div key="n" className="flex items-center gap-3"><Avatar name={s.name} size={36} /><RowLink href={`/admin/staff/${s.id}/`} sub={s.email}>{s.name}</RowLink></div>, s.roles.map((r) => ROLE_NAMES[r]).join(", "), <Chip key="s" t={!s.active ? "Switched off" : s.off ? "On leave" : "Working"} k={!s.active ? "n" : s.off ? "a" : "g"} />] }))} /></Panel>
    <Panel title="Add a person"><Pad><ActForm action={addStaff} reset className="grid gap-4"><Field name="name" label="Full name" required /><Field name="email" label="Email for signing in" type="email" autoComplete="off" required /><RoleBoxes on={["sales"]} /><button className="btn btn-red justify-self-start">Create account</button></ActForm><p className="mt-3.5 text-sm text-mut">You get a password to pass on. It is shown once, and they must choose their own at first sign-in.</p></Pad></Panel></div>
    <Panel title="Who can open what" className="mt-3.5"><Table cols={[{ h: "Page" }, ...ROLES.map((r) => ({ h: ROLE_NAMES[r] }))]} rows={NAV.flatMap((g) => g.items).map((i) => ({ key: i.href, cells: [i.label, ...ROLES.map((r) => i.roles.includes(r) ? <span key={r} className="inline-flex items-center gap-1 text-green max-md:hidden"><Check size={17} aria-hidden />Yes</span> : <span key={r} className="none text-mut">No</span>)] }))} /></Panel></>;
}
