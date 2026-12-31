import type { PayState } from "./invoice";
/** One sale, from the first question to the money. Every record shows this same line. */
export type StepKey = "enquiry" | "quotation" | "order" | "delivery" | "invoice" | "payment";
export type Step = { key: StepKey; label: string; state: "done" | "now" | "todo" | "stop"; note: string };
export type Facts = { lead?: { stage: string } | null; quote?: { status: string; no: string } | null; order?: { status: string; no: string } | null; invoice?: { state: PayState; no: string } | null };
export function saleSteps({ lead, quote, order, invoice }: Facts): Step[] {
  const o = order?.status, off = o === "Cancelled", firm = !!o && !off && o !== "New", lost = lead?.stage === "Lost" && (!order || off), paid = invoice?.state === "Paid", issued = !!invoice && !["Draft", "Credited"].includes(invoice.state);
  const step = (key: StepKey, label: string, state: Step["state"], note = ""): Step => ({ key, label, state, note });
  return [
    lost ? step("enquiry", "Enquiry", "stop", "Lost") : step("enquiry", "Enquiry", !lead || quote || order || ["Quoted", "Won"].includes(lead.stage) ? "done" : "now", !lead || quote || order ? "" : lead.stage),
    quote ? step("quotation", "Quotation", quote.status === "Accepted" || (order && !off) ? "done" : quote.status === "Declined" || lost ? "stop" : "now", quote.status) : step("quotation", "Quotation", order ? "done" : "todo", order ? "Not needed" : ""),
    order ? step("order", "Order", off ? "stop" : firm ? "done" : "now", o === "New" ? "To confirm" : off ? "Cancelled" : "Confirmed") : step("order", "Order", "todo"),
    step("delivery", "Delivery", o === "Delivered" ? "done" : firm ? "now" : "todo", o === "Delivered" ? "Delivered" : o === "Preparing" ? "Being prepared" : firm ? "To prepare" : ""),
    step("invoice", "Invoice", issued ? "done" : (firm || invoice) && !off ? "now" : "todo", invoice?.state === "Draft" ? "Draft" : issued ? "Issued" : firm ? "To prepare" : ""),
    step("payment", "Payment", paid ? "done" : issued ? "now" : "todo", invoice && issued ? invoice.state : ""),
  ];
}
