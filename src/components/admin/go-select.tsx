"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Select } from "../ui/select";
/** A choice above a list that opens the list again with that choice. */
export function GoSelect({ label, value, options, className = "" }: { label: string; value: string; options: { v: string; l: string; href: string }[]; className?: string }) {
  const router = useRouter(), [busy, start] = useTransition();
  return <span className={`block min-w-0 lg:w-44 ${className}`}><Select label={label} value={value} disabled={busy} className="input !min-h-11 !py-1.5 lg:!min-h-10" onChange={(v) => { const o = options.find((x) => x.v === v); if (o) start(() => router.push(o.href)); }} options={options.map(({ v, l }) => ({ v, l }))} /></span>;
}
