"use client";
import { useState } from "react";
import { LayoutTemplate, Send } from "lucide-react";
import { chatTemplateFull } from "@/server/actions/crm-inbox";
import { ActForm } from "./act";
import { ModernSelect } from "./modern-select";
export type TemplateOption = { name: string; body: string; vars: number; footer?: string; header?: { format: string; text: string; vars: number } | null; buttons?: { index: number; type: string; text: string; url: string | null; vars: number }[] };
const pretty = (name: string) => name.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const labelCls = "flex flex-col gap-1.5 text-[.8125rem] font-semibold tracking-wide text-mut uppercase";
export function TemplateForm({ id, list }: { id: string; list: TemplateOption[] }) {
  const [n, set] = useState(list[0]?.name ?? ""), t = list.find((x) => x.name === n);
  if (!list.length) return <div className="flex items-start gap-3 rounded-2xl bg-warnt px-4 py-3.5"><LayoutTemplate size={19} aria-hidden className="mt-0.5 shrink-0 text-warn" /><p className="text-[.9375rem]"><strong>No approved templates found.</strong> <span className="text-mut">Create one in WhatsApp Manager first, then it will appear here ready to send.</span></p></div>;
  const dynamic = (t?.buttons ?? []).filter((b) => b.vars > 0), headerMedia = t?.header && ["IMAGE", "DOCUMENT", "VIDEO"].includes(t.header.format) ? t.header.format.toLowerCase() : null;
  return <ActForm action={chatTemplateFull.bind(null, id)} className="flex flex-col gap-3">
    <div className={labelCls}>Approved template<ModernSelect name="name" value={n} onChange={set} ariaLabel="Approved template" className="normal-case tracking-normal" placeholder="Choose a template" options={list.map((x) => ({ value: x.name, label: pretty(x.name), hint: x.vars ? `${x.vars} blank${x.vars === 1 ? "" : "s"} to fill` : "Ready to send" }))} /></div>
    <div className="pop relative overflow-hidden rounded-2xl rounded-bl-md bg-greent px-4 py-3.5 shadow-[0_2px_10px_-4px_rgb(10_92_60/.35)]">
      <p className="mb-1.5 flex items-center gap-1.5 text-[.6875rem] font-bold tracking-widest text-green uppercase"><LayoutTemplate size={12} aria-hidden />Preview</p>
      {t?.header?.text && <p className="mb-1 font-semibold whitespace-pre-line">{t.header.text}</p>}
      {headerMedia && <p className="mb-1 text-sm text-mut">Header {headerMedia} — add its public link below.</p>}
      <p className="whitespace-pre-line">{t?.body}</p>
      {t?.footer && <p className="mt-1 text-sm text-mut">{t.footer}</p>}
      {(t?.buttons ?? []).map((b) => <p key={b.index} className="mt-2 rounded-full bg-white/70 px-3 py-1.5 text-center text-sm font-semibold text-green">{b.text}{b.url ? <span className="block truncate text-xs font-normal text-mut">{b.url}</span> : null}</p>)}
    </div>
    {t?.header?.format === "TEXT" && Array.from({ length: t.header.vars }, (_, i) => <label key={`h${n}${i}`} className={labelCls}>Heading text for {`{{${i + 1}}}`}<input name="hv" required className="input font-normal normal-case" /></label>)}
    {headerMedia && <><label className={labelCls}>Public https link to the header {headerMedia}<input name="headerMediaLink" type="url" required placeholder="https://…" className="input font-normal normal-case" /></label>
      {headerMedia === "document" && <label className={labelCls}>File name the customer sees<input name="headerMediaName" placeholder="quotation.pdf" className="input font-normal normal-case" /></label>}</>}
    {Array.from({ length: t?.vars ?? 0 }, (_, i) => <label key={n + i} className={labelCls}>Text for {`{{${i + 1}}}`}<input name="v" required className="input font-normal normal-case" /></label>)}
    {dynamic.map((b) => <label key={`b${n}${b.index}`} className={labelCls}>{b.type === "URL" ? `Link ending for the “${b.text}” button` : b.type === "COPY_CODE" ? "Copy code" : `Value for the “${b.text}” button`}<input name="bv" required className="input font-normal normal-case" /></label>)}
    <button className="btn btn-wa self-start"><Send size={16} aria-hidden />Send template</button>
  </ActForm>;
}
