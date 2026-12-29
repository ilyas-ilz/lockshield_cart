"use client";
import { useState } from "react";
import { ActForm, type Action } from "./act";
/** Joining two customer records cannot be undone, so it asks first, naming the
    record that stays and the number whose record will be removed. */
export function MergeCustomer({ action, keepLabel, keepPhone }: { action: Action; keepLabel: string; keepPhone: string }) {
  const [phone, setPhone] = useState("");
  return <ActForm action={action} reset onDone={() => setPhone("")} ask={{ title: "Join these two records?", text: `All leads, orders, quotations, invoices and history from the record with ${phone.trim() || "the other number"} will move to ${keepLabel} (${keepPhone}), and that other record will be deleted. This cannot be undone.`, yes: "Join records", no: "Keep separate", danger: true }} className="flex flex-wrap items-end gap-2.5 rounded-3xl border border-line bg-soft p-3.5"><label className="flex min-w-0 flex-[1_1_12rem] flex-col gap-1.5 text-sm font-medium">Other phone number<input name="phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} className="input" /></label><button className="btn btn-soft min-h-12">Join records</button></ActForm>;
}
