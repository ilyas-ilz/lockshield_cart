export const STAGES = ["New", "Contacted", "Quoted", "Won", "Lost"] as const; export type Stage = (typeof STAGES)[number];
export const SOURCES = { checkout: "Website checkout", quote: "Quote form", boq: "BOQ upload", service: "Service form", contact: "Contact form", whatsapp: "WhatsApp", phone: "Phone call" } as const; export type Source = keyof typeof SOURCES;
export const ORDER_STATUS = ["New", "Confirmed", "Preparing", "Delivered", "Cancelled"] as const; export type OrderStatus = (typeof ORDER_STATUS)[number];
const MOVES: Record<OrderStatus, OrderStatus[]> = { New: ["Confirmed", "Cancelled"], Confirmed: ["Preparing", "Cancelled"], Preparing: ["Delivered", "Cancelled"], Delivered: [], Cancelled: ["New"] };
export const canMove = (from: OrderStatus, to: OrderStatus) => MOVES[from].includes(to);
export const nextStatus = (s: OrderStatus) => MOVES[s];
export const TASK_STATUS = ["To do", "Doing", "Waiting on someone", "Done"] as const; export type TaskStatus = (typeof TASK_STATUS)[number];
export const ROLES = ["admin", "hr", "sales", "orders", "accounts", "catalogue"] as const; export type Role = (typeof ROLES)[number];
export const ROLE_NAMES: Record<Role, string> = { admin: "Admin", hr: "HR and lead manager", sales: "Sales", orders: "Orders", accounts: "Accounts", catalogue: "Catalogue" };
export const EMIRATES = ["Dubai", "Abu Dhabi", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"] as const;
export const LOST_REASONS = ["Price too high", "No reply after 3 tries", "Out of stock", "Bought elsewhere", "Not a real enquiry", "Other"] as const;

/** Gives each lead to the person with the fewest open leads. Ties go to the first name in the list. */
export function shareFairly(leads: string[], staff: { id: string; open: number }[]): Record<string, string> {
  const load = staff.map((s) => ({ ...s })), out: Record<string, string> = {};
  if (!load.length) return out;
  for (const l of leads) { const s = load.reduce((a, b) => (b.open < a.open ? b : a)); out[l] = s.id; s.open++; }
  return out;
}
/** 200 minutes becomes "3 h 20 min". */
export function wait(from: Date | string, now = new Date()) {
  const m = Math.max(0, Math.floor((now.getTime() - new Date(from).getTime()) / 60_000));
  if (m < 1) return "under a minute"; if (m < 60) return `${m} min`; if (m < 1440) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; const d = Math.floor(m / 1440); return `${d} ${d === 1 ? "day" : "days"}`;
}
/** Grey while it is still on time, amber when the limit has passed, red only when it is really late. */
export function waitTone(from: Date | string, limit = 30, now = new Date()): "n" | "a" | "r" { const m = (now.getTime() - new Date(from).getTime()) / 60_000; return m < limit ? "n" : m < limit * 4 ? "a" : "r"; }
export const median = (l: number[]) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };
