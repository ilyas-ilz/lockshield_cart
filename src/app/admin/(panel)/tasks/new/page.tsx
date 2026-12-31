import { ActForm } from "@/components/admin/act";
import { TaskFields } from "@/components/admin/task-fields";
import { Pad, Panel, Top, Two } from "@/components/admin/ui";
import { Field } from "@/components/store/field";
import { addTask } from "@/server/actions/sales";
import { NextSteps } from "@/components/admin/next-steps";
import { one } from "@/core/paging";
import { listStaff } from "@/server/repos/people";
import { isLink, linkFor } from "@/server/repos/tasks";
import { pageRole } from "@/server/staff";
export const metadata = { title: "New task" };
export default async function NewTask({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await pageRole(), q = one(await searchParams), link = isLink(q.type) && q.id ? await linkFor(q.type, q.id, s).catch(() => null) : null, staff = await listStaff();
  return <><Top title="New task" sub={link ? `About ${link.label}` : "Give a job to yourself or a colleague. They get an alert."} /><Two side={<NextSteps s={s} />}><Panel><Pad className="!pt-4"><ActForm action={addTask} className="grid gap-4">{link && <><input type="hidden" name="type" value={link.type} /><input type="hidden" name="id" value={link.id} /></>}<Field name="title" label="What needs to be done?" required /><TaskFields staff={staff} assigneeId={s.id} dueAt={null} /><Field name="note" label="Details" optional area /><button className="btn btn-red justify-self-start">Give task</button></ActForm></Pad></Panel></Two></>;
}
