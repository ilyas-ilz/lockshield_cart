"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { twoStepConfirm, twoStepStart, twoStepStop } from "@/server/actions/session";
import { Field } from "../store/field";
import { PasswordField } from "../ui/password-field";
import { ActForm } from "./act";
/** Password, then the picture for the app, the spare codes and the first code. It counts only after that first code was right. */
export function TwoStepSetup() {
  const router = useRouter(), [s, go, busy] = useActionState(twoStepStart, {}), [copied, setCopied] = useState(false);
  if (!s.qr) return <form action={go} className="grid max-w-md gap-4"><p>With this on, signing in needs your password and a code from your phone. Someone who learns your password still cannot get in. You need a free app such as Google Authenticator.</p>{s.error && <p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<PasswordField name="password" label="Your password, to be sure it is you" placeholder="Your password" autoComplete="current-password" /><button disabled={busy} className="btn btn-red justify-self-start">{busy ? "Checking" : "Set it up"}</button></form>;
  const spare = s.codes ?? [], step = "text-[1.0625rem] font-semibold";
  return <div className="grid gap-6">
    <section><h3 className={step}>1. Scan this with the app</h3><div className="mt-2 flex flex-wrap items-start gap-x-6 gap-y-3"><div role="img" aria-label="Code to scan with the authenticator app" className="size-44 shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: s.qr }} /><div className="min-w-0 max-w-sm flex-1 basis-56"><p>On this phone already? <a href={s.link} className="font-semibold text-blue hover:underline">Open it in the app</a></p><p className="mt-3">Or type this key into the app:</p><code className="mt-1 block rounded-lg bg-soft px-3 py-2 break-all select-all">{s.key}</code></div></div></section>
    <section><h3 className={step}>2. Keep these spare codes</h3><p className="mt-1">Each one works once when you do not have your phone. Print them or save them somewhere safe. They are shown only now.</p><ul className="mt-2 grid max-w-md grid-cols-2 gap-x-6 gap-y-1 rounded-lg bg-soft px-4 py-3 tabular-nums">{spare.map((c) => <li key={c}><code>{c}</code></li>)}</ul><button type="button" className="btn btn-soft mt-2.5" onClick={() => navigator.clipboard.writeText(spare.join("\n")).then(() => setCopied(true))}>{copied ? "Copied" : "Copy the codes"}</button></section>
    <section><h3 className={step}>3. Type the code the app shows now</h3><ActForm action={twoStepConfirm} onDone={() => router.refresh()} className="mt-2 flex max-w-md flex-wrap items-end gap-2.5"><Field name="code" label="Six digits" inputMode="numeric" autoComplete="one-time-code" required className="flex-1 basis-40" /><button className="btn btn-red">Turn it on</button></ActForm></section>
  </div>;
}
export function TwoStepOff() {
  const router = useRouter();
  return <ActForm action={twoStepStop} onDone={() => router.refresh()} ask={{ title: "Turn off the phone code?", text: "Then your password alone is enough to get in.", yes: "Turn it off", danger: true }} className="grid max-w-md gap-4"><p>Signing in needs your password and a code from your phone. New phone? Turn it off here, then set it up again.</p><PasswordField name="password" label="Your password" placeholder="Your password" autoComplete="current-password" /><button className="btn btn-soft justify-self-start">Turn off phone code</button></ActForm>;
}
