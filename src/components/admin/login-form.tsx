"use client";
import { KeyRound, UserRound } from "lucide-react";
import { useActionState } from "react";
import { changePassword, resetWithToken, signIn, signInCode } from "@/server/actions/session";
import { Field } from "../store/field";
import { PasswordField } from "../ui/password-field";
export function LoginForm({ changed, hello }: { changed: boolean; hello: string }) {
  const [s, go, busy] = useActionState(signIn, {});
  if (s.step === "code") return <CodeForm />;
  return <form action={go} className="flex w-full flex-col gap-4.5"><div><h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-.02em]">{hello}</h1><p className="mt-1.5 text-mut">Sign in to your staff account.</p></div>{changed && <p role="status" className="rounded-lg bg-greent px-4 py-3 text-green">Password changed. Sign in with the new one.</p>}{s.error && <p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<Field name="email" label="Email or username" icon={UserRound} autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="name@company.com" defaultValue={s.email} /><PasswordField name="password" label="Password" placeholder="Your password" autoComplete="current-password" /><button disabled={busy} className="btn btn-red mt-1 min-h-12 text-base">{busy ? "Signing in" : "Sign in"}</button><p className="text-sm text-mut">Forgot your password? Ask your admin.</p></form>;
}
/** The password was right. Now the six digits from the phone, or a spare code. */
function CodeForm() {
  const [s, go, busy] = useActionState(signInCode, { step: "code" });
  if (!s.step) return <div className="flex w-full flex-col gap-4.5"><p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p><a href="/admin/login/" className="btn btn-red min-h-12 text-base">Sign in again</a></div>;
  return <form action={go} className="flex w-full flex-col gap-4.5"><div><h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-.02em]">Code from your phone</h1><p className="mt-1.5 text-mut">Open the authenticator app and type the six digits. No phone? Use one of your spare codes.</p></div>{s.error && <p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<Field name="code" label="Code" icon={KeyRound} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} autoFocus required /><label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="trust" className="check" />Do not ask again on this device for 30 days</label><button disabled={busy} className="btn btn-red min-h-12 text-base">{busy ? "Checking" : "Sign in"}</button><p className="text-sm text-mut">Lost the phone and the spare codes? An admin can turn the phone code off for you.</p></form>;
}
export function PasswordForm({ first }: { first: boolean }) {
  const [s, go, busy] = useActionState(changePassword, {});
  return <form action={go} className="flex w-full flex-col gap-4.5"><h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-.02em]">{first ? "Choose your own password" : "Change password"}</h1>{s.error && <p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<PasswordField name="old" label={first ? "Password you were given" : "Current password"} placeholder="The one you use now" autoComplete="current-password" /><PasswordField name="next" label="New password" placeholder="At least 10 characters" autoComplete="new-password" /><PasswordField name="again" label="New password again" placeholder="Type it once more" autoComplete="new-password" /><button disabled={busy} className="btn btn-red mt-1 min-h-12 text-base">{busy ? "Saving" : "Save password"}</button></form>;
}
/** The emailed one-time reset link lands here. */
export function ResetForm({ token, bad }: { token: string; bad: boolean }) {
  const [s, go, busy] = useActionState(resetWithToken, {});
  if (bad) return <div className="flex w-full flex-col gap-4.5"><h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-.02em]">This link has expired</h1><p className="text-mut">Reset links work once and last one hour. Ask your admin to email a new one.</p><a href="/admin/login/" className="btn btn-red min-h-12 text-base">Back to sign in</a></div>;
  return <form action={go} className="flex w-full flex-col gap-4.5"><div><h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-.02em]">Choose a new password</h1><p className="mt-1.5 text-mut">You will be signed out on every device.</p></div>{s.error && <p role="alert" className="rounded-lg bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<input type="hidden" name="token" value={token} /><PasswordField name="next" label="New password" placeholder="At least 10 characters" autoComplete="new-password" /><PasswordField name="again" label="New password again" placeholder="Type it once more" autoComplete="new-password" /><button disabled={busy} className="btn btn-red mt-1 min-h-12 text-base">{busy ? "Saving" : "Save new password"}</button></form>;
}
