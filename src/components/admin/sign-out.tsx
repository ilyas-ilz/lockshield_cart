"use client";
import { LogOut } from "lucide-react";
import { useTransition } from "react";
import { signOut } from "@/server/actions/session";
import { confirmBox } from "../ui/confirm";
export function SignOut() {
  const [busy, start] = useTransition();
  return <button type="button" disabled={busy} aria-label="Sign out" title="Sign out" onClick={async () => { if (await confirmBox({ title: "Sign out?", text: "You need your password to come back in.", yes: "Sign out", no: "Stay signed in" })) start(() => signOut()); }} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-white disabled:opacity-50"><LogOut size={18} aria-hidden /></button>;
}
