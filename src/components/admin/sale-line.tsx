import Link from "@/components/link";
import { Check, X } from "lucide-react";
import type { LinkedStep } from "@/server/repos/journey";
import type { Tone } from "./ui";
const SAY = { done: "done", now: "now", todo: "not yet", stop: "stopped" };
/** Where this sale stands, with a way to each of its papers, and below it the one thing to do next. */
export function SaleLine({ steps, children }: { steps: LinkedStep[]; children?: React.ReactNode }) {
  return <section aria-label="Where this sale stands" className="no-print mb-3 overflow-hidden rounded-card border border-line bg-white"><ol className="line-steps px-1">{steps.map((s) => {
    const cls = `line-step is-${s.state} ${s.here ? "is-here" : ""}`, inner = <><span aria-hidden className="line-dot">{s.state === "done" ? <Check size={15} strokeWidth={3.5} /> : s.state === "stop" ? <X size={15} strokeWidth={3.5} /> : null}</span><span className="line-name max-w-full text-[.6875rem] font-semibold sm:text-[.9375rem]">{s.label}</span><span className="sr-only">{SAY[s.state]}</span>{s.note && <span className="max-w-full truncate text-xs text-mut max-sm:hidden">{s.note}</span>}</>;
    return <li key={s.key} className="contents">{s.href && !s.here ? <Link href={s.href} className={cls}>{inner}</Link> : <span aria-current={s.here ? "step" : undefined} className={cls}>{inner}</span>}</li>; })}</ol>{children}</section>;
}
/** The single most useful next step, in one sentence, with its button. */
export const Next = ({ say, children, k = "b" }: { say: React.ReactNode; children?: React.ReactNode; k?: Tone }) => <div className={`next next-${k}`}><p className="min-w-0 flex-1 basis-64 leading-snug font-medium">{say}</p>{children && <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&_.btn]:flex-auto">{children}</div>}</div>;
