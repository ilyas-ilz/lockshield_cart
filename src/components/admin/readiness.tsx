import Link from "@/components/link";
import type { ReadinessStatus } from "@/core/readiness";
import type { launchReadiness } from "@/server/repos/readiness";
import { Chip, Fold, Pad, when } from "./ui";

const TONE: Record<ReadinessStatus, "g" | "a" | "r" | "n"> = { Done: "g", Missing: "r", "Check manually": "a", "Deferred — owner decision": "n" };

const WORD: Record<ReadinessStatus, string> = { Done: "Done", Missing: "Missing", "Check manually": "Please check", "Deferred — owner decision": "For later" };
/** What is missing before the shop is ready, at the top of Settings. It changes nothing: every row links to the place where it is fixed. */
export function Readiness({ data }: { data: Awaited<ReturnType<typeof launchReadiness>> }) {
  const { items, summary, testOrders, savedSettings } = data, groups = [...new Set(items.map((i) => i.group))], order: ReadinessStatus[] = ["Missing", "Check manually", "Deferred — owner decision", "Done"];
  return <Fold id="readiness" title="Is the shop ready?" now={`${summary.missing} missing, ${summary.check} to check, ${summary.done} done${summary.deferred ? `, ${summary.deferred} for later` : ""}`}>
    <Pad className="!pt-4 grid gap-5">
      <p className="max-w-[80ch]"><strong className="font-semibold">Missing</strong> means nothing is filled in. <strong className="font-semibold">Please check</strong> means something is filled in, but only you know if it is right.{savedSettings ? "" : " No settings are saved yet, so the website shows starting values."}</p>
      {groups.map((g) => <section key={g}><h3 className="mb-1.5 font-semibold">{g}</h3>
        <ul className="divide-y divide-line rounded-lg border border-line">{items.filter((i) => i.group === g).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((i) => <li key={i.label} className="grid items-center gap-x-4 gap-y-1 px-3.5 py-2.5 md:grid-cols-[8.5rem_minmax(0,1fr)_auto]">
          <Chip t={WORD[i.status]} k={TONE[i.status]} /><span className="min-w-0"><strong className="font-semibold break-words">{i.label}</strong><span className="block max-w-[80ch] text-sm break-words text-mut">{i.detail}</span></span><Link href={i.href} className="inline-flex min-h-9 items-center text-[.9375rem] font-semibold text-blue hover:underline md:justify-self-end">{i.fix}</Link></li>)}</ul></section>)}
      {testOrders.total > 0 && <section><h3 className="mb-1.5 font-semibold">Orders that look like tests</h3>
        <ul className="divide-y divide-line rounded-lg border border-line">{testOrders.items.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5"><span className="min-w-0"><strong className="font-semibold">{o.no}</strong> {o.who}, {o.status}, {when(o.createdAt)}<span className="block text-sm text-mut">Why: {o.reasons.join(", ") || "looks like a test"}</span></span><span className="flex shrink-0 gap-4 text-[.9375rem] font-semibold"><Link href={`/admin/orders/${o.id}/`} className="inline-flex min-h-9 items-center text-blue hover:underline">Open order</Link>{o.leadId && <Link href={`/admin/leads/${o.leadId}/`} className="inline-flex min-h-9 items-center text-blue hover:underline">Open enquiry</Link>}</span></li>)}</ul>
        {testOrders.total > testOrders.items.length && <p className="mt-2 text-sm text-mut">These are the newest {testOrders.items.length} of {testOrders.total.toLocaleString("en-US")}. The others are in <Link href="/admin/orders/" className="font-semibold text-blue hover:underline">Orders</Link>.</p>}
        <p className="mt-3">A real customer can look like a test too, so open each order first.</p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-5"><li>Make sure it has no real customer, payment or invoice.</li><li>Press <strong className="font-semibold">Cancel order</strong> on the order. Counted stock goes back, an open enquiry is closed as Lost, and the order number stays in the history.</li><li>Open the enquiry too. If it is still open and was only a test, mark it Lost.</li><li>A delivered order cannot be cancelled. Leave it and ask an admin how to correct the report.</li></ol></section>}
    </Pad>
  </Fold>;
}
