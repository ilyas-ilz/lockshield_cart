import { Door } from "@/components/admin/door";
import { ResetForm } from "@/components/admin/login-form";
export const metadata = { title: "Reset password", robots: { index: false, follow: false } };
/** Landing page for the emailed staff reset link. No sign-in needed; the one-time token is the proof. */
export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; error?: string }> }) {
  const q = await searchParams, token = (q.token ?? "").slice(0, 200);
  return <Door><ResetForm token={token} bad={!token || !!q.error} /></Door>;
}
