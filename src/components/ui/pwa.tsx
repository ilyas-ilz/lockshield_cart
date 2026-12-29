"use client";
import { Download, Share, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
type Ask = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let ask: Ask | null = null; const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
if (typeof window !== "undefined") { window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ask = e as Ask; tell(); }); window.addEventListener("appinstalled", () => { ask = null; tell(); }); }
/** Starts the service worker on built sites only, so development never shows old files. Also says when the phone is offline. */
export function Pwa() {
  const [off, setOff] = useState(false);
  useEffect(() => { if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {}); const f = () => setOff(!navigator.onLine); f(); const sw = navigator.serviceWorker, m = (e: MessageEvent) => { if (e.data === "saved") setOff(true); }; sw?.addEventListener("message", m); sw?.startMessages?.(); sw?.controller?.postMessage("saved?"); window.addEventListener("online", f); window.addEventListener("offline", f); return () => { sw?.removeEventListener("message", m); window.removeEventListener("online", f); window.removeEventListener("offline", f); }; }, []);
  return off ? <p role="status" className="pop fixed inset-x-0 top-0 z-60 flex items-center justify-center gap-2 bg-ink px-4 py-2 pt-[max(.5rem,env(safe-area-inset-top))] text-sm font-medium text-white"><WifiOff size={16} aria-hidden />No connection. Your cart is saved.</p> : null;
}
/** Shows only where installing is possible: Android and computers get the real prompt, iPhones get the two steps. */
export function InstallButton() {
  const p = useSyncExternalStore(sub, () => ask, () => null), [ios, setIos] = useState(false), [open, setOpen] = useState(false);
  useEffect(() => { const n = navigator as Navigator & { standalone?: boolean }; setIos((/iPhone|iPad|iPod/.test(n.userAgent) || (n.platform === "MacIntel" && n.maxTouchPoints > 1)) && !n.standalone); }, []);
  if (!p && !ios) return null;
  return <div><button type="button" aria-expanded={ios ? open : undefined} onClick={async () => { if (!p) { setOpen(!open); return; } await p.prompt(); await p.userChoice; ask = null; tell(); }} className="btn btn-deep"><Download size={18} aria-hidden />{ios ? "Add to home screen" : "Install the shop app"}</button>{open && <p role="status" className="pop mt-3 max-w-[34ch] text-[.9375rem]">Tap <Share size={17} className="inline align-text-bottom" aria-label="the Share button" /> in Safari, then “Add to Home Screen”.</p>}</div>;
}
