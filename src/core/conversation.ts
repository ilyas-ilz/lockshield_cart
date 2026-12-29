export type ConversationState = { lastInboundAt: Date | null; lastOutboundAt: Date | null; waitingSince: Date | null };
export type MessageEvent = { direction: "in" | "out"; at: Date };
const DAY = 86_400_000;
const later = (a: Date | null, b: Date) => (a && a > b ? a : b);
/** Safe for late or repeated webhook events: the result never depends on arrival order going backwards in time. */
export function applyMessage(s: ConversationState, m: MessageEvent): ConversationState {
  if (m.direction === "out") {
    const lastOutboundAt = later(s.lastOutboundAt, m.at);
    const answered = !s.lastInboundAt || lastOutboundAt >= s.lastInboundAt;
    return { ...s, lastOutboundAt, waitingSince: answered ? null : s.waitingSince };
  }
  const lastInboundAt = later(s.lastInboundAt, m.at);
  if (s.lastOutboundAt && m.at <= s.lastOutboundAt) return { ...s, lastInboundAt };
  const waitingSince = s.waitingSince && s.waitingSince < m.at ? s.waitingSince : m.at;
  return { ...s, lastInboundAt, waitingSince };
}
/** Free-form replies are allowed only within 24 hours of the customer's last message. */
export const canReplyFreely = (s: ConversationState, now: Date) => !!s.lastInboundAt && now.getTime() - s.lastInboundAt.getTime() < DAY;
