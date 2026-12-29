import { aed } from "./money";
type Line = { name: string; qty: number };
/** Short enough for a WhatsApp link even with a very long cart. */
export function orderMessage(o: { no: string; lines: Line[]; totalFils: number; needsQuote: boolean; deliveryFils?: number | null; emirate: string; url: string }) {
  const shown = o.lines.slice(0, 15).map((l) => `${l.qty} x ${l.name.slice(0, 90)}`), more = o.lines.length - shown.length;
  return [`Hello Lock Shield Cart, I placed order ${o.no}.`, "", ...shown, ...(more > 0 ? [`and ${more} more ${more === 1 ? "item" : "items"}`] : []), "", o.needsQuote ? "Please send the price for this list." : `Total ${aed(o.totalFils)}${o.deliveryFils === null ? " + delivery" : ""}`, `Deliver to: ${o.emirate}`, o.url].join("\n");
}
