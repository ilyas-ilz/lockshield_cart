"use client";
import { useRouter } from "next/navigation";
import { useFormStatus } from "react-dom";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { Result } from "@/server/staff";
import { Select } from "../ui/select";
import { confirmBox, type Ask } from "../ui/confirm";
export type Action = (prev: Result | null, form: FormData) => Promise<Result>;
const EV = "lsc-toast";
export function Toaster() {
  const [r, set] = useState<Result | null>(null); useEffect(() => { let t = 0; const f = (e: Event) => { const x = (e as CustomEvent<Result>).detail; clearTimeout(t); set(x); t = window.setTimeout(() => set(null), x.ok ? 3500 : 8000); }; addEventListener(EV, f); return () => { removeEventListener(EV, f); clearTimeout(t); }; }, []);
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-24 z-60 flex justify-center lg:bottom-7">{r && <p key={r.at} role={r.ok ? undefined : "alert"} className={`pop max-w-md rounded-2xl px-5 py-3.5 font-medium shadow-[0_18px_50px_-12px_rgb(15_16_19/.45)] ${r.ok ? "bg-wa text-white" : "bg-white text-bad ring-2 ring-red"}`}>{r.ok ? r.msg : r.error}</p>}</div>;
}
/** The message and the next page are handled as soon as the answer arrives: the button itself may be gone after the screen refreshes. */
function useAct(action: Action, done?: () => void) {
  const router = useRouter(), cb = useRef(done); cb.current = done;
  const [r, go, busy] = useActionState(async (prev: Result | null, f: FormData): Promise<Result> => { let x: Result; try { x = await action(prev, f); } catch (e) { if (typeof (e as { digest?: unknown }).digest === "string" && String((e as { digest: string }).digest).startsWith("NEXT_")) throw e; x = { ok: false, at: Date.now(), error: "Not saved. Check your connection and try again." }; } if (!(x.ok && x.secret)) dispatchEvent(new CustomEvent(EV, { detail: x })); if (x.ok && x.href) router.push(x.href); return x; }, null);
  useEffect(() => { if (r?.ok) cb.current?.(); }, [r]); return [r, go, busy] as const;
}
/** Keeps what was typed when the server refuses it; clears only after success when `reset` is set. */
export function ActForm({ action, children, className, reset, onDone, label, ask, asks }: { ask?: Ask; /** A question for one of several buttons, found by its value. */ asks?: Record<string, Ask>; action: Action; children: React.ReactNode; className?: string; reset?: boolean; onDone?: () => void; label?: string }) {
  const ref = useRef<HTMLFormElement>(null), [r, go, busy] = useAct(action, () => { if (reset) ref.current?.reset(); onDone?.(); });
  return <form ref={ref} aria-label={label} className={className} onSubmit={async (e) => { e.preventDefault(); const s = (e.nativeEvent as SubmitEvent).submitter, d = new FormData(e.currentTarget, s); const q = asks?.[(s as HTMLButtonElement | null)?.value ?? ""] ?? ask; if (q && !(await confirmBox(q))) return; startTransition(() => go(d)); }}><fieldset disabled={busy} className="contents">{children}</fieldset>{r?.ok && r.secret && <Secret msg={r.msg} value={r.secret} />}</form>;
}
function Secret({ msg, value }: { msg: string; value: string }) { const [c, set] = useState(false); return <div role="status" className="pop mt-3 w-full rounded-2xl bg-warnt p-4 text-warn"><p className="font-medium">{msg}</p><p className="mt-1.5 flex flex-wrap items-center gap-3"><code className="rounded-lg bg-white px-2.5 py-1.5 text-base text-ink">{value}</code><button type="button" className="btn btn-white" onClick={() => navigator.clipboard.writeText(value).then(() => set(true))}>{c ? "Copied" : "Copy"}</button></p><p className="mt-2 text-sm">Shown only once.</p></div>; }
export function ActButton({ action, children, className = "btn btn-soft", ask, data, label, disabled }: { action: Action; children: React.ReactNode; className?: string; ask?: Ask; data?: Record<string, string>; label?: string; disabled?: boolean }) {
  const [r, go, busy] = useAct(action);
  const run = async () => { if (ask && !(await confirmBox(ask))) return; const f = new FormData(); for (const [k, v] of Object.entries(data ?? {})) f.set(k, v); startTransition(() => go(f)); };
  return <><button type="button" aria-label={label} aria-busy={busy} disabled={busy || disabled} onClick={run} className={className}>{children}</button>{r?.ok && r.secret && <Secret msg={r.msg} value={r.secret} />}</>;
}
export function Save({ children = "Save", className = "btn btn-red" }: { children?: React.ReactNode; className?: string }) { useFormStatus(); return <button className={className}>{children}</button>; }
/** Saves as soon as the choice changes. */
export function ActSelect({ action, name, value, options, label, className = "input" }: { action: Action; name: string; value: string; options: { v: string; l: string }[]; label: string; className?: string }) {
  const [r, go, busy] = useAct(action); return <Select label={label} disabled={busy} value={value} className={className} onChange={(v) => { const f = new FormData(); f.set(name, v); startTransition(() => go(f)); }} options={options} />;
}
