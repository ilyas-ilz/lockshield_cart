import { notFound } from "next/navigation";
import { ActButton, ActForm } from "@/components/admin/act";
import { TaskFields } from "@/components/admin/task-fields";
import { Avatar, Fold, KV, More, Pad, Panel, Status, Top, Two, when, Who } from "@/components/admin/ui";
import { TASK_STATUS } from "@/core/crm";
import { taskChange, taskComment, taskStatus } from "@/server/actions/sales";
import { names, safeId } from "@/server/repos/crm";
import { listStaff } from "@/server/repos/people";
import { linkHref, mayTask, tasks } from "@/server/repos/tasks";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Task" };
export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole(), _id = safeId((await params).id), t = _id && (await tasks().findOne({ _id })); if (!t || !mayTask(t, s)) notFound(); const id = String(t._id), [who, staff] = await Promise.all([names(), listStaff()]), href = t.link && linkHref(t.link, s);
  const late = !!t.dueAt && t.dueAt < new Date() && t.status !== "Done";
  return <><Top title={t.title} sub={<Status s={t.status} />}>{TASK_STATUS.filter((x) => x !== t.status).map((x) => <ActButton key={x} action={taskStatus.bind(null, id)} data={{ status: x }} className={x === "Done" ? "btn btn-red" : "btn btn-soft"}>{x === "Done" ? "Mark done" : x}</ActButton>)}</Top>
    <Two side={<><Panel title="Details"><Pad><KV items={[["Does it", <Who key="a" name={who[t.assigneeId]} />], ["Given by", <Who key="b" name={who[t.byId]} />], ["Due", t.dueAt ? <span key="d" className={late ? "font-medium text-bad" : ""}>{when(t.dueAt)}{late ? ", late" : ""}</span> : "No date"], ["About", t.link ? href ? <More key="l" href={href}>{t.link.label}</More> : t.link.label : null], ["Finished", when(t.doneAt)]]} /></Pad></Panel>
        <Fold title="Change the person or date"><Pad className="!pt-3"><ActForm key={String(t.updatedAt)} action={taskChange.bind(null, id)} className="grid gap-4"><TaskFields staff={staff} assigneeId={t.assigneeId} dueAt={t.dueAt} /><button className="btn btn-soft">Save</button></ActForm></Pad></Fold></>}>
      <Panel title="Details and comments"><ul>{t.comments.map((c, i) => <li key={i} className="flex gap-3 border-t border-line px-4 py-3"><Avatar name={c.by} /><div className="min-w-0 flex-1"><p className="text-sm text-mut">{c.by}, {when(c.at)}</p><p className="break-words whitespace-pre-line">{c.text}</p></div></li>)}</ul><ActForm action={taskComment.bind(null, id)} reset className="flex items-end gap-2.5 border-t border-line px-4 py-3.5"><label className="flex min-w-0 flex-1 flex-col gap-1.5 text-[.9375rem] font-medium">Add a comment<input name="text" className="input font-normal" /></label><button className="btn btn-tint">Send</button></ActForm></Panel></Two></>;
}
