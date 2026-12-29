import { ActForm } from "@/components/admin/act";
import { TaskFields } from "@/components/admin/task-fields";
import { Pad, Panel, Top } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { addTask } from "@/server/actions/sales";
import { NextSteps } from "@/components/admin/next-steps";
import { listStaff } from "@/server/repos/people";
import { isLink, linkFor } from "@/server/repos/tasks";
import { pageRole } from "@/server/staff";
export const metadata = { title: "New task" };
export default async function NewTask({ searchParams }: { searchParams: Promise<{ type?: string; id?: string }> }) { const s = await pageRole(), q = await searchParams, link = isLink(q.type) && q.id ? await linkFor(q.type, q.id, s).catch(() => null) : null, staff = await listStaff(); return <><Top title="New task" sub={link ? `About ${link.label}` : "Give work to anyone on the team."} /><div className="grid items-start gap-3 xl:grid-cols-[1.2fr_1fr]"><Panel className="pt-4"><Pad><ActForm action={addTask} className="grid gap-4">{link && <><input type="hidden" name="type" value={link.type} /><input type="hidden" name="id" value={link.id} /></>}<Field name="title" label="What needs to be done" required /><TaskFields staff={staff} assigneeId={s.id} dueAt={null} /><Field name="note" label="Details" optional area /><button className="btn btn-red justify-self-start">Give task</button></ActForm></Pad></Panel><NextSteps s={s} /></div></>; }
