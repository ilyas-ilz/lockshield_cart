import Link from "next/link";
import type { ReadinessStatus } from "@/core/readiness";
import { launchReadiness } from "@/server/repos/readiness";
import { Chip, Pad, Panel, when } from "./ui";

const TONE: Record<ReadinessStatus, "g" | "a" | "r" | "n"> = { Done: "g", Missing: "r", "Check manually": "a", "Deferred — owner decision": "n" };

/** Launch readiness, at the top of Settings (admin only, like the rest of Settings:
    it covers the TRN, connection names and test orders). Read-only: every row links
    to the page where the fix is made, and nothing here changes data. */
export async function Readiness() {
  const { items, summary, testOrders, savedSettings } = await launchReadiness();
  const groups = [...new Set(items.map((i) => i.group))];
  return <Panel id="readiness" title="Launch readiness" className="xl:col-span-2" more={<span className="flex flex-wrap gap-1.5"><Chip t={`${summary.done} done`} k="g" /><Chip t={`${summary.missing} missing`} k={summary.missing ? "r" : "g"} /><Chip t={`${summary.check} check manually`} k={summary.check ? "a" : "g"} />{summary.deferred > 0 && <Chip t={`${summary.deferred} deferred`} k="n" />}</span>}>
    <Pad className="grid gap-4">
      <p className="max-w-[80ch] text-[.9375rem] text-mut">What is still missing or unconfirmed before launch. <strong className="text-ink">Missing</strong> means nothing is saved. <strong className="text-ink">Check manually</strong> means a value exists but code cannot prove it is the real, confirmed one — for example a built-in starting value nobody has replaced yet. <strong className="text-ink">Deferred</strong> means the owner has deliberately left it for later; it is not counted as missing. This panel never changes anything; each row links to where the fix is made.{savedSettings ? "" : " No settings have been saved yet, so the website is showing built-in starting values."}</p>
      {groups.map((g) => <div key={g}>
        <h3 className="mb-1.5 text-sm font-semibold tracking-wide text-mut uppercase">{g}</h3>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {items.filter((i) => i.group === g).map((i) => <li key={i.label} className="grid gap-x-3.5 gap-y-2 px-3.5 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <span className="min-w-0 max-w-[72ch]"><strong className="font-semibold break-words">{i.label}</strong><span className="block text-sm break-words text-mut">{i.detail}</span></span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-col sm:items-end sm:gap-1.5"><Chip t={i.status} k={TONE[i.status]} /><Link href={i.href} className="inline-flex min-h-9 items-center text-sm font-semibold whitespace-nowrap text-blue underline underline-offset-2">{i.fix}</Link></span>
          </li>)}
        </ul>
      </div>)}
      {testOrders.total > 0 && <div>
        <h3 className="mb-1.5 text-sm font-semibold tracking-wide text-mut uppercase">Possible test orders — check each one by hand</h3>
        <div className="rounded-2xl border border-line bg-soft p-3.5">
          <p className="text-[.9375rem]">These only <em>look</em> like tests. A real customer can ask for a sample, so open each order and be sure before cancelling. Nothing is cancelled from this panel.</p>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed">
            <li>Open the order and check it is not a real customer, payment or invoice.</li>
            <li>Use <strong>Cancel order</strong> on the order page and confirm in the dialog. Cancelling puts tracked stock back, closes a still-open linked lead as Lost, and keeps the order number and history — never delete an order.</li>
            <li>Afterwards open the linked lead: if it is still open and it was only a test, mark it Lost there. A lead already marked Won is left alone by cancelling, so check it yourself.</li>
            <li>A delivered order cannot be cancelled. If a delivered order was a test, leave the record and ask an admin how to correct the reports; do not reopen or delete it.</li>
          </ol>
          <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
            {testOrders.items.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-1 px-3.5 py-2.5">
              <span className="min-w-0"><Link href={`/admin/orders/${o.id}/`} className="font-semibold underline underline-offset-2">{o.no}</Link> <span className="text-mut">{o.who} · {o.status} · {when(o.createdAt)}</span><span className="block text-sm text-warn">Why flagged: {o.reasons.join("; ") || "test-looking details"}</span></span>
              <span className="flex shrink-0 gap-3 text-sm font-semibold"><Link href={`/admin/orders/${o.id}/`} className="inline-flex min-h-9 items-center text-blue underline underline-offset-2">Open order</Link>{o.leadId && <Link href={`/admin/leads/${o.leadId}/`} className="inline-flex min-h-9 items-center text-blue underline underline-offset-2">Linked lead</Link>}</span>
            </li>)}
          </ul>
          {testOrders.total > testOrders.items.length && <p className="mt-2 text-sm text-mut">Showing the newest {testOrders.items.length} of {testOrders.total.toLocaleString("en-US")}. The rest are in <Link href="/admin/orders/" className="font-semibold underline underline-offset-2">Orders</Link>.</p>}
        </div>
      </div>}
    </Pad>
  </Panel>;
}
