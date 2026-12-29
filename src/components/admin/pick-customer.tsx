"use client";
import { useRouter } from "next/navigation";
import { Finder } from "./finder";
export function PickCustomer({ to }: { to: string }) { const r = useRouter(); return <Finder<{ id: string; name: string; sub: string }> kind="customer" label="Find a customer by name or phone" sub={(x) => x.sub} onPick={(x) => r.push(to + x.id)} />; }
