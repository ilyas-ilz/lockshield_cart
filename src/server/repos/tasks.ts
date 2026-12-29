import { ObjectId } from "mongodb";
import type { TaskStatus } from "@/core/crm";
import { has } from "@/core/access";
import type { Staff } from "../staff";
import type { Task } from "../crm-types";
import { col } from "../db";
import { listStaff, notify } from "./people";
export const tasks = () => col<Task>("tasks");
const WHERE = { lead: { c: "leads", p: "leads", r: ["hr", "sales"] }, order: { c: "orders", p: "orders", r: ["orders", "accounts"] }, invoice: { c: "invoices", p: "invoices", r: ["accounts"] }, product: { c: "products", p: "products", r: ["catalogue"] } } as const;
export type LinkType = keyof typeof WHERE; export const isLink = (t: unknown): t is LinkType => typeof t === "string" && t in WHERE;
/** The name comes from the record itself. The task never opens a record for someone whose role cannot see it. */
export async function linkFor(type: LinkType, id: string, s: Staff): Promise<Task["link"]> { const w = WHERE[type]; if (!has(s.roles, w.r)) throw new Error("Your role cannot open this record"); const d = await col<any>(w.c).findOne({ _id: type === "product" ? Number(id) : ObjectId.isValid(id) ? new ObjectId(id) : null }); if (!d || (s.own && type === "lead" && d.ownerId !== s.id)) throw new Error("Record not found"); return { type, id, label: String(d.no ?? (d.company || d.name)).slice(0, 80) }; }
export const linkHref = (l: NonNullable<Task["link"]>, s: Staff) => (has(s.roles, WHERE[l.type].r) ? `/admin/${WHERE[l.type].p}/${l.id}/` : null);
export async function createTask(i: { title: string; assigneeId: string; dueAt: Date | null; link: Task["link"]; note?: string }, by: { id: string; name: string }) { const who = (await listStaff()).find((x) => x.id === i.assigneeId); if (!who) throw new Error("Choose who should do it"); const now = new Date(), _id = new ObjectId(); await tasks().insertOne({ _id, title: i.title, assigneeId: i.assigneeId, byId: by.id, status: "To do", dueAt: i.dueAt, link: i.link, comments: i.note ? [{ at: now, by: by.name, text: i.note }] : [], doneAt: null, createdAt: now, updatedAt: now }); if (i.assigneeId !== by.id) await notify([i.assigneeId], `${by.name} gave you a task: ${i.title}`, `/admin/tasks/${_id}/`); return String(_id); }
/** People see tasks they do or gave. Admin and HR see all. */
export const mayTask = (t: Task, s: Staff) => t.assigneeId === s.id || t.byId === s.id || has(s.roles, ["hr"]);
export async function moveTask(id: string, status: TaskStatus, s: Staff) { const t = await tasks().findOne({ _id: new ObjectId(id) }); if (!t || !mayTask(t, s)) throw new Error("Task not found"); if (t.status === status) return; const now = new Date(); await tasks().updateOne({ _id: t._id }, { $set: { status, updatedAt: now, doneAt: status === "Done" ? now : null }, $push: { comments: { at: now, by: s.name, text: `Moved to ${status}` } } }); if (status === "Done" && t.byId !== s.id) await notify([t.byId], `${s.name} finished: ${t.title}`, `/admin/tasks/${id}/`); }
