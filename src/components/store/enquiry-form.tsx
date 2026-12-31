"use client";
import { Check, FileUp, MessageCircle, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { EMIRATES } from "@/core/crm";
import { sendEnquiry, startUpload } from "@/server/actions/enquiry";
import { Field } from "./field";
import { HumanCheck } from "./human-check";
import { visitFrom } from "./track";
/** Phone photos are often over 5 MB. This makes them quick to send on mobile data. */
async function smaller(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1_500_000) return f;
  try { const b = await createImageBitmap(f), k = Math.min(1, 2200 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = b.width * k; c.height = b.height * k; c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height); const o = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.85)); return o && o.size < f.size ? new File([o], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f; } catch { return f; }
}
export function EnquiryForm({ kind, siteKey }: { kind: "quote" | "message" | "service"; siteKey?: string }) {
  const [s, send, busy] = useActionState(sendEnquiry, {}), [about, setAbout] = useState(""), [file, setFile] = useState<{ name: string; ticket?: string; error?: string } | null>(null), top = useRef<HTMLDivElement>(null), pick = useRef<HTMLInputElement>(null);
  /* One key per form opening: a retry/double-submit returns the same enquiry, never a duplicate lead or email. */
  const started = useRef(Date.now()), key = useRef(""); if (!key.current) key.current = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  useEffect(() => { setAbout((new URLSearchParams(location.search).get("about") ?? "").slice(0, 200)); }, []);
  useEffect(() => { if (s.ok || s.error) { top.current?.focus(); (window as any).turnstile?.reset?.(); } }, [s]);
  async function choose(f0?: File) {
    if (!f0) return; setFile({ name: f0.name }); const f = await smaller(f0);
    try { const r = await startUpload(f.name, f.size, key.current); if ("error" in r) { setFile({ name: f0.name, error: r.error }); return; } const u = await fetch(r.url, { method: "PUT", body: f, headers: { "Content-Type": r.type } }); setFile(u.ok ? { name: f0.name, ticket: r.ticket } : { name: f0.name, error: "The file did not arrive. Try again." }); }
    catch { setFile({ name: f0.name, error: "The connection dropped. Try again." }); }
  }
  if (s.ok) return <div ref={top} tabIndex={-1} role="status" className="pop flex flex-col items-start gap-4 rounded-card bg-greent p-6 text-green lg:p-9"><span className="bounce check-draw grid size-13 place-items-center rounded-full bg-wa text-white"><Check aria-hidden /></span><p className="text-2xl leading-tight font-semibold tracking-tight">We have your request</p><p>Our team will contact you on the number you gave. For a faster answer, continue on WhatsApp.</p><a href={s.wa} data-wa="after-form" target="_blank" rel="noopener" className="btn btn-wa"><MessageCircle size={18} aria-hidden />Continue on WhatsApp</a></div>;
  const waiting = !!file && !file.ticket && !file.error, F = s.fields ?? {};
  return <form onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget); d.set("from", visitFrom()); d.set("elapsed", String(Date.now() - started.current)); startTransition(() => send(d)); }} noValidate className="relative flex flex-col gap-3.5 rounded-card bg-soft p-5 lg:p-6">
    <input type="hidden" name="kind" value={kind} /><input type="hidden" name="key" value={key.current} /><input type="hidden" name="about" value={about} /><input type="hidden" name="ticket" value={file?.ticket ?? ""} /><input type="hidden" name="fileName" value={file?.name ?? ""} /><input name="company-fax-2" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[999rem] h-px w-px" />
    {s.error && <div ref={top} tabIndex={-1} role="alert" className="field-error rounded-2xl bg-redt px-4 py-3 font-medium text-deep">{s.error}</div>}
    {kind === "quote" && <><div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void choose(e.dataTransfer.files[0]); }} className="relative rounded-card border-2 border-dashed border-ink bg-amber/25 p-5"><input ref={pick} id="boq" type="file" accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png,.webp,.heic" onChange={(e) => void choose(e.target.files?.[0])} className="peer sr-only" /><label htmlFor="boq" className="flex min-h-14 cursor-pointer items-center gap-4 font-medium peer-focus-visible:outline-3 peer-focus-visible:outline-[#1d4f91]"><span className="grid size-13 shrink-0 place-items-center rounded-full bg-red text-white">{file?.ticket ? <Check className="bounce" aria-hidden /> : <FileUp aria-hidden />}</span><span className="min-w-0"><span className="block text-lg leading-tight">{file ? file.name : <><span className="lg:hidden">Take a photo or choose a file</span><span className="max-lg:hidden">Drop your BOQ here or choose a file</span></>}</span><span className="text-sm font-normal" role="status">{waiting ? "Uploading" : file?.ticket ? "File added" : "PDF, Excel, CSV or photo, up to 15 MB"}</span></span></label>{file && !waiting && <button type="button" onClick={() => { setFile(null); if (pick.current) pick.current.value = ""; }} aria-label="Remove file" className="absolute top-2 right-2 grid size-11 place-items-center rounded-full"><X size={18} aria-hidden /></button>}{file?.error && <p role="alert" className="mt-2 font-medium text-bad">{file.error}</p>}</div></>}
    <Field area name="message" label={kind === "quote" ? "Or write what you need" : kind === "service" ? "What do you have?" : "Your message"} placeholder={kind === "quote" ? "Example: 20 smoke detectors, 4 call points" : kind === "service" ? "Example: 12 powder units, 6 kg" : undefined} defaultValue={about ? `I need a price for: ${about}` : undefined} error={F.message} />
    <div className="grid gap-3.5 md:grid-cols-2"><Field name="name" label="Your name" autoComplete="name" error={F.name} /><Field name="phone" label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="05X XXX XXXX" error={F.phone} />{kind !== "message" && <Field name="company" label="Company" optional autoComplete="organization" />}{kind === "service" ? <Field name="emirate" label="Emirate" optional options={EMIRATES} /> : <Field name="email" label="Email" type="email" optional autoComplete="email" error={F.email} className={kind === "message" ? "md:col-span-2" : undefined} />}</div>
    <HumanCheck siteKey={siteKey} action={kind} />
    <button disabled={busy || waiting} className="btn btn-red min-h-13 self-stretch text-base md:self-start md:px-8">{busy ? "Sending" : kind === "quote" ? "Get my price" : kind === "service" ? "Request a visit" : "Send message"}</button>
    <p className="text-sm text-mut">We use your details only to answer this request.</p></form>;
}
