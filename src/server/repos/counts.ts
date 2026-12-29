import { cache } from "react";
import type { Staff } from "../staff";
import { col } from "../db";
import { has } from "@/core/access";
import { leads } from "./people";
/** Small numbers beside the menu — actionable queues only, each matching its page's unfiltered list. Lead desk = unassigned open leads. WhatsApp chats = conversations waiting for a reply (own chats only for own-only staff); website enquiries are never in that badge or list, they live in Pipeline / Lead desk. Pipeline itself has no badge, so one checkout is not counted again there. */
export const navCounts = cache(async (s: Staff) => {
  const can = (...r: Parameters<typeof has>[1][number][]) => has(s.roles, r), own = s.own ? { ownerId: s.id } : {};
  const [desk, wc, tasks, orders, carts, notices] = await Promise.all([
    can("hr") ? leads().countDocuments({ ownerId: null, stage: { $in: ["New", "Contacted", "Quoted"] } }) : 0,
    can("hr", "sales", "orders") ? col("conversations").countDocuments({ waitingSince: { $ne: null }, ...own }) : 0,
    col("tasks").countDocuments({ assigneeId: s.id, status: { $ne: "Done" } }), can("orders") ? col("orders").countDocuments({ status: "New" }) : 0,
    can("hr") ? col("carts").countDocuments({ contacted: null, updatedAt: { $lt: new Date(Date.now() - 2 * 3600_000) } }) : 0, col("notices").countDocuments({ staffId: s.id, readAt: null }) ]);
  return { desk, waiting: wc, tasks, orders, carts, notices };
});
