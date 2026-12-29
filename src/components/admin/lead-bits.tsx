"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LOST_REASONS, STAGES } from "@/core/crm";
import { weightedFils } from "@/core/crm-plus";
import { aed } from "@/core/money";
import { assign, setStage } from "@/server/actions/crm";
import { ActButton, ActForm } from "./act";
import { ModernSelect } from "./modern-select";
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
export function StageBar({ id, stage }: { id: string; stage: string }) {
  const [lost, setLost] = useState(false), at = STAGES.indexOf(stage as any), main = STAGES.slice(0, 4);
  return <div className="mb-3.5"><div role="group" aria-label="Stage" className="grid grid-cols-3 gap-1.5 md:grid-cols-5">{main.map((s, i) => <ActButton key={s} action={setStage.bind(null, id)} data={{ stage: s }} disabled={s === stage} label={s === stage ? `${s}, current stage` : `Move to ${s}`} className={`btn w-full !min-h-11 disabled:!opacity-100 ${s === stage ? "bg-[#0b5c3c] text-white" : at < 4 && i < at ? "bg-greent text-green" : "btn-soft"}`}>{s}</ActButton>)}<button type="button" aria-expanded={lost} disabled={stage === "Lost"} onClick={() => setLost(!lost)} className={`btn !min-h-11 disabled:!opacity-100 max-md:col-span-2 ${stage === "Lost" ? "bg-ink text-white" : "btn-soft"}`}>Lost</button></div>
    {lost && stage !== "Lost" && <ActForm action={setStage.bind(null, id)} onDone={() => setLost(false)} className="pop mt-2.5 flex flex-wrap items-end gap-2.5 rounded-card border border-line bg-white p-4 shadow-[0_16px_40px_-20px_rgb(15_16_19/.4)]"><input type="hidden" name="stage" value="Lost" /><div className="flex min-w-0 flex-1 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Why was it lost?</span><ModernSelect ariaLabel="Why was it lost?" name="lostReason" required placeholder="Choose a reason" className="block min-w-0" buttonClassName="w-full" options={LOST_REASONS.map((r) => ({ value: r, label: cap(r) }))} /></div><button className="btn btn-red">Mark as lost</button></ActForm>}</div>;
}
/** Owner picker: choosing saves straight away (same assign action and toast as before). */
export function OwnerSelect({ id, ownerId, staff }: { id: string; ownerId: string | null; staff: { id: string; name: string }[] }) {
  const router = useRouter(), [busy, start] = useTransition();
  const pick = (v: string) => start(async () => {
    const f = new FormData(); f.set("staffId", v);
    try {
      const r = await assign(id, ownerId, null, f);
      dispatchEvent(new CustomEvent("lsc-toast", { detail: r }));
      if (r.ok) router.refresh();
    } catch { dispatchEvent(new CustomEvent("lsc-toast", { detail: { ok: false, at: Date.now(), error: "Not saved. Check your connection and try again." } })); }
  });
  return <div className="flex min-w-0 flex-col gap-1.5"><span className="text-[.9375rem] font-medium">Owner</span>
    <ModernSelect ariaLabel="Owner" value={ownerId ?? ""} onChange={pick} disabled={busy} className="block min-w-0" buttonClassName="w-full"
      options={[...(ownerId && staff.some((s) => s.id === ownerId) ? [] : [{ value: ownerId ?? "", label: "No owner" }]), ...staff.map((s) => ({ value: s.id, label: cap(s.name) }))]} />
    {busy && <span className="text-sm text-mut" role="status">Saving…</span>}</div>;
}

/** Deal money on a card or row: value, chance, weighted value and expected close. Nothing shows until a value is set. */
export function DealBits({ dealValueFils, probability, expectedCloseAt, pipelineStage, emptyDash }: { dealValueFils?: number | null; probability?: number | null; expectedCloseAt?: Date | string | null; pipelineStage?: string | null; emptyDash?: boolean }) {
  if (!dealValueFils && probability == null && !expectedCloseAt && !pipelineStage) return emptyDash ? <span className="text-mut" aria-label="No deal value set">—</span> : null;
  const close = expectedCloseAt ? new Date(expectedCloseAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dubai" }) : "";
  return <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 text-sm">
    {pipelineStage && <span title={cap(pipelineStage)} className="max-w-full rounded-full bg-bluet px-2.5 py-0.5 text-[.8125rem] font-semibold break-words text-blue">{cap(pipelineStage)}</span>}
    {dealValueFils ? <span className="font-semibold break-words">{aed(dealValueFils)}</span> : null}
    {probability != null && <span className="break-words text-mut">{probability}% chance</span>}
    {dealValueFils && probability != null ? <span className="break-words text-mut">· {aed(weightedFils(dealValueFils, probability))} weighted</span> : null}
    {close && <span className="break-words text-mut">· closes {close}</span>}
  </div>;
}
export const TagChips = ({ tags }: { tags?: string[] | null }) => tags?.length ? <span className="flex flex-wrap gap-1">{tags.map((t) => <span key={t} className="rounded-full bg-soft px-2 py-0.5 text-[.8125rem] font-medium">{cap(t)}</span>)}</span> : <span className="text-mut">—</span>;
export const ConsentChip = ({ consent }: { consent?: { whatsapp: string } | null }) => {
  const v = consent?.whatsapp ?? "unknown";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[.8125rem] font-semibold whitespace-nowrap ${v === "opted-in" ? "bg-greent text-green" : v === "opted-out" ? "bg-redt text-bad" : "bg-[#eceef1] text-ink"}`}>{v === "opted-in" ? "Opted in" : v === "opted-out" ? "Opted out" : "Not asked"}</span>;
};
