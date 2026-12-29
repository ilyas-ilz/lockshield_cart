"use client";
import { useState } from "react";
import { Finder } from "./finder";
export function PickInvoiceCustomer() { const [c, set] = useState<{ id: string; name: string; sub: string } | null>(null); return <><Finder<{ id: string; name: string; sub: string }> kind="customer" label="Find a customer by name or phone" sub={(x) => x.sub} onPick={set} /><input type="hidden" name="customerId" value={c?.id ?? ""} />{c && <p className="rounded-2xl bg-greent px-4 py-3 font-medium text-green">{c.name}, {c.sub}</p>}<button disabled={!c} className="btn btn-red justify-self-start">Start invoice</button></>; }
