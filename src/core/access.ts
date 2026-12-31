import type { Role } from "./crm";
export type Count = "desk" | "waiting" | "tasks" | "orders" | "carts";
export type NavPage = { label: string; href: string; roles: Role[]; count?: Count };
/** One entry of the menu. Its pages are tabs at the top of the screen, so the menu itself stays short. */
export type NavItem = { label: string; short?: string; icon: string; pages: NavPage[] };
export type MenuItem = NavItem & { href: string };
export type Menu = { group: string; items: MenuItem[] }[];
const ALL: Role[] = ["admin", "hr", "sales", "orders", "accounts", "catalogue"], one = (label: string, icon: string, href: string, roles: Role[], count?: Count, short?: string): NavItem => ({ label, short, icon, pages: [{ label, href, roles, count }] });
/** One list decides the menu, the tabs, the phone menu and who may open each page. Selling follows the order in which a sale happens. */
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "", items: [one("Home", "home", "/admin/", ALL), one("Tasks", "tasks", "/admin/tasks/", ALL, "tasks")] },
  { group: "Selling", items: [
    { label: "Enquiries", icon: "board", pages: [{ label: "All enquiries", href: "/admin/leads/", roles: ["admin", "hr", "sales"] }, { label: "Without an owner", href: "/admin/lead-desk/", roles: ["admin", "hr"], count: "desk" }, { label: "Unfinished carts", href: "/admin/carts/", roles: ["admin", "hr"], count: "carts" }] },
    { label: "WhatsApp", short: "Chats", icon: "inbox", pages: [{ label: "Chats", href: "/admin/inbox/", roles: ["admin", "hr", "sales", "orders"], count: "waiting" }, { label: "Group messages", href: "/admin/broadcasts/", roles: ["admin", "hr"] }, { label: "Automatic actions", href: "/admin/automations/", roles: ["admin", "hr"] }] },
    one("Quotations", "file", "/admin/quotes/", ["admin", "hr", "sales", "orders"]),
    one("Orders", "box", "/admin/orders/", ["admin", "orders", "accounts"], "orders"),
    one("Invoices", "receipt", "/admin/invoices/", ["admin", "accounts"]),
    one("Customers", "users", "/admin/customers/", ["admin", "hr", "sales", "orders", "accounts"])] },
  { group: "Shop", items: [
    { label: "Products", icon: "tag", pages: [{ label: "All products", href: "/admin/products/", roles: ["admin", "catalogue"] }, { label: "Stock", href: "/admin/products/stock/", roles: ["admin", "catalogue"] }, { label: "Prices from a file", href: "/admin/products/prices/", roles: ["admin", "catalogue"] }, { label: "Categories", href: "/admin/categories/", roles: ["admin", "catalogue"] }] },
    { label: "Website", icon: "layout", pages: [{ label: "Pages", href: "/admin/pages/", roles: ["admin", "catalogue"] }, { label: "Guides", href: "/admin/articles/", roles: ["admin", "catalogue"] }, { label: "Old links", href: "/admin/redirects/", roles: ["admin", "catalogue"] }] }] },
  { group: "Office", items: [
    { label: "Reports", icon: "chart", pages: [{ label: "Reports", href: "/admin/reports/", roles: ["admin", "hr"] }, { label: "Team", href: "/admin/team/", roles: ["admin", "hr"] }] },
    { label: "Settings", icon: "gear", pages: [{ label: "Settings", href: "/admin/settings/", roles: ["admin"] }, { label: "Staff", href: "/admin/staff/", roles: ["admin"] }, { label: "Change history", href: "/admin/audit/", roles: ["admin"] }] }] },
];
export const has = (mine: readonly Role[], need: readonly Role[]) => mine.includes("admin") || need.some((r) => mine.includes(r));
export const menuFor = (mine: readonly Role[]): Menu => NAV.map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, pages: i.pages.filter((p) => has(mine, p.roles)) })).filter((i) => i.pages.length).map((i) => ({ ...i, href: i.pages[0]!.href })) })).filter((g) => g.items.length);
/** The entry and the tab an address belongs to. The longest address wins, so Stock is not mistaken for All products. */
export function placeOf(menu: Menu, path: string) {
  let best: { item: MenuItem; page: NavPage } | null = null;
  for (const item of menu.flatMap((g) => g.items)) for (const page of item.pages) if ((page.href === "/admin/" ? path === page.href : path.startsWith(page.href)) && (!best || page.href.length > best.page.href.length)) best = { item, page };
  return best;
}
/** What a person may start from anywhere with the New button. */
const NEW: { label: string; hint: string; href: string; roles: Role[] }[] = [
  { label: "Enquiry", hint: "Someone called or visited", href: "/admin/leads/new/", roles: ["hr", "sales"] },
  { label: "Quotation", hint: "Prices for a customer", href: "/admin/quotes/new/", roles: ["hr", "sales", "orders"] },
  { label: "Invoice", hint: "Without an order", href: "/admin/invoices/new/", roles: ["accounts"] },
  { label: "Task", hint: "Ask a colleague, or note it for yourself", href: "/admin/tasks/new/", roles: ALL },
  { label: "Product", hint: "Add it to the shop", href: "/admin/products/new/", roles: ["catalogue"] },
];
export const newFor = (mine: readonly Role[]) => NEW.filter((n) => has(mine, n.roles)).map(({ label, hint, href }) => ({ label, hint, href }));
const TABS: Record<Role, string[]> = { admin: ["", "leads", "inbox", "orders"], hr: ["", "leads", "inbox", "tasks"], sales: ["", "leads", "inbox", "tasks"], orders: ["", "orders", "inbox", "tasks"], accounts: ["", "invoices", "orders", "tasks"], catalogue: ["", "products", "pages", "tasks"] };
/** The four phone tabs for a person's main job. Everything else sits under More. */
export function tabsFor(mine: readonly Role[]): MenuItem[] { const main = (["admin", "hr", "sales", "orders", "accounts", "catalogue"] as const).find((r) => mine.includes(r)) ?? "sales", all = menuFor(mine).flatMap((g) => g.items); return TABS[main].map((t) => all.find((i) => i.href === (t ? `/admin/${t}/` : "/admin/"))!).filter(Boolean); }
/** Sales staff without a wider role see only what is theirs. */
export const onlyOwn = (mine: readonly Role[]) => !mine.some((r) => r !== "sales" && r !== "catalogue");
