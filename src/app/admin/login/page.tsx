import { redirect } from "next/navigation";
import { Door } from "@/components/admin/door";
import { LoginForm } from "@/components/admin/login-form";
import { hello } from "@/core/dates";
import { currentStaff } from "@/server/staff";
export const metadata = { title: "Staff sign in", robots: { index: false, follow: false }, manifest: "/admin.webmanifest" };
export default async function Login({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  if (await currentStaff()) redirect("/admin/");
  return <Door><LoginForm hello={hello()} changed={(await searchParams).changed === "1"} /></Door>;
}
