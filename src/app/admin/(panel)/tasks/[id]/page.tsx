import { notFound } from "next/navigation";
import { ActButton, ActForm } from "@/components/admin/act";
import { TaskFields } from "@/components/admin/task-fields";
import { Avatar, KV, More, Pad, Panel, Status, Top, when, Who } from "@/components/admin/ui";
import { TASK_STATUS } from "@/core/crm";
import { taskChange, taskComment, taskStatus } from "@/server/actions/sales";
import { names, safeId } from "@/server/repos/crm";
import { listStaff } from "@/server/repos/people";
import { linkHref, mayTask, tasks } from "@/server/repos/tasks";
import { pageRole } from "@/server/staff";
export const metadata = { title: "Task" };
export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await pageRole(), _id = safeId((await params).id), t = _id && (await tasks().findOne({ _id })); if (!t || !mayTask(t, s)) notFound(); const id = String(t._id), [who, staff] = await Promise.all([names(), listStaff()]), href = t.link && linkHref(t.link, s);
  return <><Top title={t.title} sub={<Status s={t.status} />}>{TASK_STATUS.filter((x) => x !== t.status).map((x) => <ActButton key={x} action={taskStatus.bind(null, id)} data={{ status: x }} className={x === "Done" ? "btn btn-red" : "btn btn-soft"}>{x === "Done" ? "Mark done" : x}</ActButton>)}</Top>
    <div className="grid items-start gap-3 xl:grid-cols-[1.5fr_1fr]"><Panel title="Comments"><ul>{t.comments.map((c, i) => <li key={i} className="flex gap-3 border-t border-line px-4.5 py-3.5"><Avatar name={c.by} /><div className="min-w-0 flex-1"><p className="text-sm text-mut">{c.by}, {when(c.at)}</p><p className="break-words whitespace-pre-line">{c.text}</p></div></li>)}</ul><ActForm action={taskComment.bind(null, id)} reset className="flex flex-wrap items-end gap-2.5 border-t border-line px-4.5 py-3"><label className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1.5 text-sm font-medium">Add a comment<input name="text" className="input" /></label><button className="btn btn-tint min-h-12">Send</button></ActForm></Panel>
      <div className="flex flex-col gap-3"><Panel title="Details"><Pad><KV items={[["Does it", <Who key="a" name={who[t.assigneeId]} />], ["Given by", <Who key="b" name={who[t.byId]} />], ["Due", t.dueAt ? <span key="d" className={t.dueAt < new Date() && t.status !== "Done" ? "font-medium text-bad" : ""}>{when(t.dueAt)}</span> : "No date"], ["About", t.link ? href ? <More key="l" href={href}>{t.link.label}</More> : t.link.label : null], ["Finished", when(t.doneAt)]]} /></Pad></Panel><Panel title="Change"><Pad><ActForm key={String(t.updatedAt)} action={taskChange.bind(null, id)} className="grid gap-4"><TaskFields staff={staff} assigneeId={t.assigneeId} dueAt={t.dueAt} /><button className="btn btn-soft justify-self-start">Save</button></ActForm></Pad></Panel></div></div></>;
}
