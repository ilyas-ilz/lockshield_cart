"use client";
import { ArrowRight, UserRound } from "lucide-react";
import { useActionState } from "react";
import { changePassword, signIn } from "@/server/actions/session";
import { Field } from "../store/field";
import { PasswordField } from "../ui/password-field";
export function LoginForm({ changed, hello }: { changed: boolean; hello: string }) {
  const [s, go, busy] = useActionState(signIn, {});
  return <form action={go} className="flex w-full flex-col gap-4.5"><div><h1 className="h-page">{hello}</h1><p className="mt-1.5 text-mut">Sign in to your staff account.</p></div>{changed && <p role="status" className="rounded-2xl bg-greent px-4 py-3 text-green">Password changed. Sign in with the new one.</p>}{s.error && <p role="alert" className="rounded-2xl bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<Field name="email" label="Email or username" icon={UserRound} autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="name@company.com" defaultValue={s.email} /><PasswordField name="password" label="Password" placeholder="Your password" autoComplete="current-password" /><button disabled={busy} className="btn btn-red group mt-1 min-h-13 text-base">{busy ? "Signing in" : <>Sign in<ArrowRight size={19} aria-hidden className="transition-transform duration-200 group-hover:translate-x-1" /></>}</button><p className="text-center text-sm text-mut">Forgot your password? Ask your admin.</p></form>;
}
export function PasswordForm({ first }: { first: boolean }) {
  const [s, go, busy] = useActionState(changePassword, {});
  return <form action={go} className="flex w-full flex-col gap-4.5"><h1 className="h-page">{first ? "Choose your own password" : "Change password"}</h1>{s.error && <p role="alert" className="rounded-2xl bg-redt px-4 py-3 font-medium text-deep">{s.error}</p>}<PasswordField name="old" label={first ? "Password you were given" : "Current password"} placeholder="The one you use now" autoComplete="current-password" /><PasswordField name="next" label="New password" placeholder="At least 10 characters" autoComplete="new-password" /><PasswordField name="again" label="New password again" placeholder="Type it once more" autoComplete="new-password" /><button disabled={busy} className="btn btn-red mt-1 min-h-13 text-base">{busy ? "Saving" : "Save password"}</button></form>;
}
