import Link from "@/components/link";
import { ChevronRight } from "lucide-react";
import { has } from "@/core/access";
import { navCounts } from "@/server/repos/counts";
import type { Staff } from "@/server/staff";
import { Empty, Panel } from "./ui";
/** What still needs this person elsewhere. Fills a list that is short today, so the page is never a dead end. */
export async function NextSteps({ s, skip }: { s: Staff; skip?: string }) {
  const c = await navCounts(s), one = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;
  const l = [[c.waiting, "/admin/inbox/", `Answer ${one(c.waiting, "customer", "customers")}`, "They are waiting for a reply"], [c.desk, "/admin/lead-desk/", `Give out ${one(c.desk, "enquiry", "enquiries")}`, "Nobody looks after them yet"], [c.orders, "/admin/orders/?status=New", `Confirm ${one(c.orders, "order", "orders")}`, "Placed on the website"], [has(s.roles, ["hr"]) ? c.carts : 0, "/admin/carts/", `Call about ${one(c.carts, "unfinished cart", "unfinished carts")}`, "They left a number and did not order"], [c.tasks, "/admin/tasks/", `Finish ${one(c.tasks, "task", "tasks")}`, "Given to you"]] as [number, string, string, string][];
  const open = l.filter(([n, h]) => n > 0 && h !== skip);
  return <Panel title="What needs you now">{open.length ? <ul>{open.map(([, h, t, sub]) => <li key={h} className="border-t border-line"><Link href={h} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-soft"><span className="min-w-0 flex-1"><strong className="block leading-snug font-semibold">{t}</strong><span className="block text-sm text-mut">{sub}</span></span><ChevronRight size={18} aria-hidden className="shrink-0 text-mut" /></Link></li>)}</ul> : <Empty>Nothing is waiting. Well done.</Empty>}</Panel>;
}
