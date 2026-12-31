"use client";
import { useEffect, useState, type ReactNode } from "react";
import { markChatRead } from "@/server/actions/crm-inbox";
/** Opening a chat marks it read once. The refresh timer re-renders the page, not this effect. */
export function MarkReadOnOpen({ id }: { id: string }) {
  useEffect(() => { const t = setTimeout(() => { void markChatRead(id).catch(() => null); }, 600); return () => clearTimeout(t); }, [id]);
  return null;
}
/** Everything else that can be sent, one button each. The chosen one opens below the buttons; the others keep what was typed. */
export function ChatTools({ tools }: { tools: { id: string; label: string; icon: ReactNode; body: ReactNode }[] }) {
  const [on, set] = useState("");
  return <><div role="group" aria-label="Send something else" className="no-bar -mx-3.5 mt-2.5 flex gap-1.5 overflow-x-auto px-3.5 lg:mx-0 lg:flex-wrap lg:px-0">{tools.map((t) => <button key={t.id} type="button" aria-expanded={on === t.id} aria-controls={`tool-${t.id}`} onClick={() => set(on === t.id ? "" : t.id)} className={`press inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border px-3 text-[.9375rem] font-medium whitespace-nowrap lg:min-h-10 ${on === t.id ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-field"}`}>{t.icon}{t.label}</button>)}</div>
    {tools.map((t) => <div key={t.id} id={`tool-${t.id}`} hidden={on !== t.id} className="mt-3 border-t border-line pt-3">{t.body}</div>)}</>;
}
