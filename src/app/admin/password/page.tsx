import { redirect } from "next/navigation";
import { Door } from "@/components/admin/door";
import { PasswordForm } from "@/components/admin/login-form";
import { currentStaff } from "@/server/staff";
export const metadata = { title: "Change password", robots: { index: false, follow: false } };
export default async function Password() { const s = await currentStaff(); if (!s) redirect("/admin/login/"); return <Door><PasswordForm first={s.mustChange} /></Door>; }
