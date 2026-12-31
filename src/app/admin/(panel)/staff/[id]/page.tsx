import { notFound } from "next/navigation";
import { ActButton, ActForm } from "@/components/admin/act";
import { RoleBoxes } from "@/components/admin/role-boxes";
import { Chip, KV, More, Pad, Panel, Top, Two } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { hasTwoStep } from "@/server/auth";
import { editStaff, emailReset, newPass, resetTwoStep, setActive, setOff } from "@/server/actions/manage";
import { leads, listStaff } from "@/server/repos/people";
import { tasks } from "@/server/repos/tasks";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Staff member" };
export default async function StaffMember({ params }: { params: Promise<{ id: string }> }) {
  const me = await pageRole("admin"), { id } = await params, p = (await listStaff(true)).find((x) => x.id === id); if (!p) notFound(); const [two, open, jobs] = await Promise.all([hasTwoStep(id), leads().countDocuments({ ownerId: id, stage: { $in: ["New", "Contacted", "Quoted"] } }), tasks().countDocuments({ assigneeId: id, status: { $ne: "Done" } })]);
  return <><Top title={p.name} sub={<Chip t={!p.active ? "Switched off" : p.off ? "On leave" : "Working"} k={!p.active ? "n" : p.off ? "a" : "g"} />}>{p.active && <ActButton action={setOff.bind(null, id, !p.off)} ask={{ title: p.off ? "Back at work?" : "Mark on leave?", text: p.off ? "New enquiries can be given to this person again." : "New enquiries will not be given to this person.", yes: p.off ? "Back at work" : "Mark on leave", no: "Cancel" }}>{p.off ? "Back at work" : "Mark on leave"}</ActButton>}</Top>
    <Two side={<><Panel title="Work now"><Pad><KV items={[["Open enquiries", open ? <More key="l" href={`/admin/leads/?view=table&owner=${id}`}>{open}</More> : 0], ["Open tasks", jobs ? <More key="t" href={`/admin/tasks/?show=${id}`}>{jobs}</More> : 0]]} /></Pad></Panel>
        <Panel title="Signing in"><Pad className="grid justify-items-start gap-3"><KV items={[["Signs in with", p.email], ["Phone code", two ? "On" : "Off"]]} /><ActButton action={newPass.bind(null, id)} ask={{ title: "Make a new password?", text: "The old password stops working and this person is signed out everywhere.", yes: "Make new password", no: "Cancel" }}>New password</ActButton><ActButton action={emailReset.bind(null, id)} ask={{ title: "Email a reset link?", text: `${p.name} gets a one-time link at ${p.email}. It expires in 1 hour. The old password works until the link is used.`, yes: "Email reset link", no: "Cancel" }}>Email reset link</ActButton>
          {two && id !== me.id && <><p className="mt-1">Lost the phone? Turn the phone code off, so this person can sign in with only the password.</p><ActButton action={resetTwoStep.bind(null, id)} ask={{ title: "Turn off the phone code?", text: `Until ${p.name} sets it up again, the password alone opens this account. Do this only when you are sure who is asking.`, yes: "Turn it off", danger: true }}>Turn off phone code</ActButton></>}</Pad></Panel>
        {id !== me.id && <Panel title={p.active ? "When someone leaves" : "This account is off"}><Pad>{p.active ? <><p className="mb-3">Switch the account off. Open enquiries wait for a new owner and the history stays.</p><ActButton action={setActive.bind(null, id, false)} ask={{ title: "Switch this account off?", text: "They are signed out now. Their open enquiries wait for a new owner.", yes: "Switch off", danger: true }}>Switch account off</ActButton></> : <ActButton action={setActive.bind(null, id, true)}>Switch account on</ActButton>}</Pad></Panel>}</>}>
      <Panel title="Name and roles"><Pad><ActForm key={p.name + p.roles.join()} action={editStaff.bind(null, id)} className="grid gap-4"><Field name="name" label="Full name" defaultValue={p.name} required /><RoleBoxes on={p.roles} /><button className="btn btn-red justify-self-start">Save</button></ActForm></Pad></Panel></Two></>;
}
