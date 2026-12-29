import { More, Pad, Panel, RowLink, Status, when } from "./ui";
import { col } from "@/server/db";
import type { Task } from "@/server/crm-types";
import { names } from "@/server/repos/crm";
export async function LinkedTasks({ type, id }: { type: string; id: string }) { const [l, who] = await Promise.all([col<Task>("tasks").find({ "link.type": type as any, "link.id": id }).sort({ createdAt: -1 }).limit(20).toArray(), names()]); return <Panel title="Tasks" more={<More href={`/admin/tasks/new/?type=${type}&id=${id}`}>Assign task</More>}><Pad>{l.length ? <ul className="flex flex-col gap-3">{l.map((t) => <li key={String(t._id)} className="flex items-start justify-between gap-3"><RowLink href={`/admin/tasks/${t._id}/`} sub={`${who[t.assigneeId] ?? "Someone"}${t.dueAt ? `, due ${when(t.dueAt)}` : ""}`}>{t.title}</RowLink><Status s={t.status} /></li>)}</ul> : <p className="text-mut">No tasks yet.</p>}</Pad></Panel>; }
