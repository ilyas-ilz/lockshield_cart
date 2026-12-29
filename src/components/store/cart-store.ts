"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
export type CartItem = { id: number; qty: number };
const KEY = "lsc-cart", EMPTY: CartItem[] = []; let mem: CartItem[] | null = null; const subs = new Set<() => void>();
function read(): CartItem[] {
  if (mem) return mem;
  try { const j = JSON.parse(localStorage.getItem(KEY) ?? "[]"); mem = Array.isArray(j) ? j.filter((x) => Number.isInteger(x?.id) && Number.isInteger(x?.qty) && x.qty > 0).slice(0, 200) : []; } catch { mem = []; }
  return mem!;
}
function write(next: CartItem[]) { mem = next; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: the cart lasts for this visit */ } subs.forEach((f) => f()); }
const subscribe = (f: () => void) => { const s = (e: StorageEvent) => { if (e.key === KEY) { mem = null; f(); } }; subs.add(f); window.addEventListener("storage", s); return () => { subs.delete(f); window.removeEventListener("storage", s); }; };
/* First client render must match the server (empty cart): the saved count is only
   shown after mount, so a returning shopper never triggers a hydration mismatch
   on the header/dock badge, add buttons or the mini-cart. */
export function useCart() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? items : EMPTY;
}
export const cart = {
  add(id: number, qty = 1) { const l = read(), old = l.find((x) => x.id === id); write(old ? l.map((x) => (x.id === id ? { id, qty: Math.min(9999, x.qty + qty) } : x)) : [...l, { id, qty }]); },
  set(id: number, qty: number) { write(qty < 1 ? read().filter((x) => x.id !== id) : read().map((x) => (x.id === id ? { id, qty: Math.min(9999, qty) } : x))); },
  clear() { write([]); },
};
