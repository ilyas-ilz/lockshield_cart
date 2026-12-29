import type { Role } from "./crm";
export type NavItem = { label: string; short?: string; hint?: string; href: string; icon: string; roles: Role[]; count?: "desk" | "waiting" | "tasks" | "orders" | "carts" };
/** One list decides the menu, the phone tabs and who may open each page. */
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Work", items: [
    { label: "Home", href: "/admin/", icon: "home", roles: ["admin", "hr", "sales", "orders", "accounts", "catalogue"] },
    { label: "Lead desk", short: "Lead desk", hint: "Needs an owner", href: "/admin/lead-desk/", icon: "split", roles: ["admin", "hr"], count: "desk" },
    { label: "Pipeline", short: "Pipeline", hint: "All leads and deals", href: "/admin/leads/", icon: "board", roles: ["admin", "hr", "sales"] },
    { label: "WhatsApp chats", short: "Chats", hint: "Conversations only", href: "/admin/inbox/", icon: "inbox", roles: ["admin", "hr", "sales", "orders"], count: "waiting" },
    { label: "Broadcasts", href: "/admin/broadcasts/", icon: "megaphone", roles: ["admin", "hr"] },
    { label: "Automations", href: "/admin/automations/", icon: "workflow", roles: ["admin", "hr"] },
    { label: "Tasks", href: "/admin/tasks/", icon: "tasks", roles: ["admin", "hr", "sales", "orders", "accounts", "catalogue"], count: "tasks" }] },
  { group: "Sales", items: [
    { label: "Customers", href: "/admin/customers/", icon: "users", roles: ["admin", "hr", "sales", "orders", "accounts"] },
    { label: "Orders", href: "/admin/orders/", icon: "box", roles: ["admin", "orders", "accounts"], count: "orders" },
    { label: "Quotations", href: "/admin/quotes/", icon: "file", roles: ["admin", "hr", "sales", "orders"] },
    { label: "Invoices", href: "/admin/invoices/", icon: "receipt", roles: ["admin", "accounts"] },
    { label: "Unfinished carts", href: "/admin/carts/", icon: "cart", roles: ["admin", "hr"], count: "carts" }] },
  { group: "Shop", items: [
    { label: "Products", href: "/admin/products/", icon: "tag", roles: ["admin", "catalogue"] },
    { label: "Categories", href: "/admin/categories/", icon: "grid", roles: ["admin", "catalogue"] },
    { label: "Pages", href: "/admin/pages/", icon: "layout", roles: ["admin", "catalogue"] },
    { label: "Guides", href: "/admin/articles/", icon: "pen", roles: ["admin", "catalogue"] },
    { label: "Redirects", href: "/admin/redirects/", icon: "route", roles: ["admin", "catalogue"] }] },
  { group: "Manage", items: [
    { label: "Team", href: "/admin/team/", icon: "team", roles: ["admin", "hr"] },
    { label: "Reports", href: "/admin/reports/", icon: "chart", roles: ["admin", "hr"] },
    { label: "Staff and roles", href: "/admin/staff/", icon: "key", roles: ["admin"] },
    { label: "Settings", href: "/admin/settings/", icon: "gear", roles: ["admin"] },
    { label: "Change history", href: "/admin/audit/", icon: "clock", roles: ["admin"] }] },
];
export const has = (mine: readonly Role[], need: readonly Role[]) => mine.includes("admin") || need.some((r) => mine.includes(r));
export const menuFor = (mine: readonly Role[]) => NAV.map((g) => ({ ...g, items: g.items.filter((i) => has(mine, i.roles)) })).filter((g) => g.items.length);
const TABS: Record<Role, string[]> = { admin: ["", "lead-desk", "inbox", "orders"], hr: ["", "lead-desk", "inbox", "tasks"], sales: ["", "leads", "inbox", "tasks"], orders: ["", "orders", "inbox", "tasks"], accounts: ["", "invoices", "customers", "tasks"], catalogue: ["", "products", "pages", "tasks"] };
/** The four phone tabs for a person's main job. Everything else sits under More. */
export function tabsFor(mine: readonly Role[]): NavItem[] { const main = (["admin", "hr", "sales", "orders", "accounts", "catalogue"] as const).find((r) => mine.includes(r)) ?? "sales", all = menuFor(mine).flatMap((g) => g.items); return TABS[main].map((t) => all.find((i) => i.href === (t ? `/admin/${t}/` : "/admin/"))!).filter(Boolean); }
/** Sales staff without a wider role see only what is theirs. */
export const onlyOwn = (mine: readonly Role[]) => !mine.some((r) => r !== "sales" && r !== "catalogue");
