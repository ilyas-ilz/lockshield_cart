import { db } from "./db";
/** Safe to run again; existing indexes are left alone. */
export async function ensureIndexes() {
  const ix = (c: string, l: [Record<string, 1 | -1>, object?][]) => db.collection(c).createIndexes(l.map(([key, o]) => ({ key, ...o })));
  await Promise.all([
    ix("products", [[{ "sourceImages.src": 1 }], [{ slug: 1 }, { unique: true }], [{ sku: 1 }, { unique: true, partialFilterExpression: { sku: { $type: "string" } } }], [{ terms: 1 }], [{ categoryIds: 1, hidden: 1, sort: 1, _id: 1 }], [{ brandSlug: 1, hidden: 1, sort: 1, _id: 1 }], [{ tagSlugs: 1, hidden: 1, sort: 1, _id: 1 }], [{ hidden: 1, sort: 1, _id: 1 }]]),
    ix("categories", [[{ path: 1 }, { unique: true }], [{ parentId: 1 }]]),
    ix("brands", [[{ path: 1 }, { unique: true }]]),
    ix("articles", [[{ status: 1, date: -1 }]]),
    /* CRM: mergedPhones is looked up on every inbound message/import ($or with phone) and had no index — a full scan per message. owner+lastContact serves own-only list sort; consent+lastContact serves broadcast segment sample sort. */
    ix("customers", [[{ phone: 1 }, { unique: true }], [{ mergedPhones: 1 }], [{ ownerId: 1, lastContactAt: -1, _id: -1 }], [{ lastContactAt: -1 }], [{ tags: 1 }], [{ "consent.whatsapp": 1, tags: 1 }], [{ emirate: 1, "consent.whatsapp": 1, lastContactAt: -1 }], [{ ownerId: 1, "consent.whatsapp": 1, lastContactAt: -1 }]]),
    /* leads: created+stage+source+owner+firstReply is the covered dashboard/report/performance scan; stage+owner+deal+probability covers pipeline sums; customer+stage+created is the open-lead lookup on every message; owner+waiting / waiting+_id serve waiting lists; owner+followUp serves Home follow-ups. */
    ix("leads", [[{ ownerId: 1, stage: 1, createdAt: -1 }], [{ stage: 1, createdAt: -1 }], [{ createdAt: 1, stage: 1, source: 1, ownerId: 1, firstReplyMin: 1 }], [{ stage: 1, ownerId: 1, dealValueFils: 1, probability: 1 }], [{ customerId: 1, stage: 1, createdAt: -1 }], [{ ownerId: 1, waitingSince: 1, _id: 1 }], [{ waitingSince: 1, _id: 1 }], [{ createdAt: -1 }], [{ ownerId: 1, followUpAt: 1, stage: 1 }], [{ followUpAt: 1, stage: 1 }], [{ expectedCloseAt: 1 }], [{ pipelineStage: 1, stage: 1 }], [{ stage: 1, waitingSince: -1, createdAt: -1, _id: -1 }], [{ stage: 1, updatedAt: -1, _id: -1 }]]),
    ix("orders", [[{ no: 1 }, { unique: true }], [{ token: 1 }, { unique: true }], [{ key: 1 }, { unique: true }], [{ status: 1, createdAt: -1 }], [{ customerId: 1, createdAt: -1 }], [{ createdAt: 1, status: 1 }], [{ "contact.phone": 1, createdAt: -1 }], [{ "spam.held": 1, createdAt: -1 }]]),
    ix("quotes", [[{ no: 1 }, { unique: true }], [{ token: 1 }, { unique: true }], [{ customerId: 1, updatedAt: -1 }], [{ status: 1, createdAt: -1 }], [{ ownerId: 1, status: 1 }]]),
    ix("invoices", [[{ no: 1 }, { unique: true }], [{ orderId: 1 }], [{ status: 1, createdAt: -1 }], [{ status: 1, creditOf: 1, dueAt: 1 }], [{ officialNo: 1 }, { unique: true, partialFilterExpression: { officialNo: { $type: "string" } } }]]),
    ix("tasks", [[{ assigneeId: 1, status: 1, dueAt: 1 }], [{ byId: 1, status: 1 }], [{ "link.id": 1 }]]),
    ix("activities", [[{ customerId: 1, at: -1 }], [{ leadId: 1, at: -1 }]]),
    /* conversations: customerId had no index yet assign/merge/automation updateMany by it; owner+updated/waiting serve inbox+sidebar sorts, owner+status+snoozed+waiting covers the CRM-strip counts, owner+lastInbound+lastRead covers unread counts. messages: at+direction+internal+by covers volume/agent grouping; conversation+at+direction+internal covers own-only volume. */
    ix("conversations", [[{ phone: 1 }, { unique: true }], [{ customerId: 1 }], [{ waitingSince: 1, _id: 1 }], [{ ownerId: 1, updatedAt: -1, _id: -1 }], [{ ownerId: 1, waitingSince: 1, _id: 1 }], [{ ownerId: 1, status: 1, snoozedUntil: 1, waitingSince: 1 }], [{ ownerId: 1, lastInboundAt: 1, lastReadAt: 1 }], [{ status: 1, updatedAt: -1, _id: -1 }], [{ tags: 1, updatedAt: -1 }], [{ priority: 1, waitingSince: 1 }], [{ snoozedUntil: 1 }], [{ updatedAt: -1, _id: -1 }]]),
    ix("messages", [[{ waId: 1 }, { unique: true, partialFilterExpression: { waId: { $type: "string" } } }], [{ conversationId: 1, at: 1, direction: 1, internal: 1 }], [{ at: 1, direction: 1, internal: 1, by: 1 }], [{ broadcastId: 1, waId: 1, status: 1 }], [{ mediaId: 1 }, { partialFilterExpression: { mediaId: { $type: "string" } } }]]), 
    ix("quickReplies", [[{ active: 1, title: 1 }], [{ shortcut: 1 }, { unique: true, partialFilterExpression: { shortcut: { $gt: "" } } }]]),
    /* broadcasts: created+counters covers the CRM-strip sum; status+started serves the sending queue. Recipients: broadcast+waId+status is the per-message rollup update; status+broadcast is the queued count. Runs: automation+subject+at+status is the dedupe check. */
    ix("broadcasts", [[{ status: 1, scheduledAt: 1 }], [{ status: 1, startedAt: 1 }], [{ createdAt: -1 }], [{ createdAt: 1, sent: 1, delivered: 1, read: 1, failed: 1 }], [{ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: "string" } } }]]),
    ix("broadcastRecipients", [[{ key: 1 }, { unique: true }], [{ broadcastId: 1, status: 1 }], [{ broadcastId: 1, waId: 1, status: 1 }], [{ status: 1, broadcastId: 1 }], [{ waId: 1 }]]),
    ix("automations", [[{ enabled: 1, trigger: 1 }], [{ createdAt: -1 }]]),
    ix("automationRuns", [[{ key: 1 }, { unique: true }], [{ status: 1, runAt: 1 }], [{ automationId: 1, subject: 1, at: -1, status: 1 }], [{ automationId: 1, eventId: 1 }], [{ at: -1, _id: -1 }]]), 
    ix("stockMovements", [[{ orderId: 1 }], [{ productId: 1, at: -1 }]]),
    ix("carts", [[{ updatedAt: 1 }], [{ phone: 1 }]]),
    ix("leads", [[{ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: "string" } } }], [{ phone: 1, createdAt: -1 }], [{ "spam.held": 1, createdAt: -1 }], [{ fileKey: 1 }, { unique: true, partialFilterExpression: { fileKey: { $type: "string" } } }]]),
    ix("emailSends", [[{ status: 1, at: -1 }], [{ at: 1 }, { expireAfterSeconds: 90 * 86_400 }]]),
    ix("notices", [[{ staffId: 1, readAt: 1, at: -1 }], [{ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: "string" } } }]]),
    ix("auditLog", [[{ at: -1 }]]),
    ix("pageVersions", [[{ slug: 1, at: -1 }]]),
    /* Old sign-ins and used-up codes disappear by themselves. */
    ix("session", [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]]), ix("verification", [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]]),
    ix("rateLimits", [[{ until: 1 }, { expireAfterSeconds: 0 }]]),
    ix("searches", [[{ found: 1, n: -1 }], [{ at: 1 }, { expireAfterSeconds: 200 * 86_400 }]]),
    ix("clicks", [[{ day: 1, place: 1, page: 1 }], [{ at: 1 }, { expireAfterSeconds: 400 * 86_400 }]]),
  ]);
}
