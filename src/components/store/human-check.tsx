"use client";
import Script from "next/script";
import { useEffect, useRef } from "react";
/** Cloudflare Turnstile. Token lands in hidden "cf-turnstile-response"; action
    binds the token to this form so a contact token cannot be replayed at checkout. */
export function HumanCheck({ siteKey, action = "enquiry" }: { siteKey?: string; action?: string }) {
  const box = useRef<HTMLDivElement>(null), id = useRef<string | undefined>(undefined);
  useEffect(() => () => { if (id.current) (window as any).turnstile?.remove?.(id.current); }, []);
  if (!siteKey) return null;
  return <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="lazyOnload" onReady={() => { if (box.current && !box.current.childElementCount) id.current = (window as any).turnstile?.render(box.current, { sitekey: siteKey, size: "flexible", action, "expired-callback": () => id.current && (window as any).turnstile?.reset?.(id.current), "error-callback": () => id.current && (window as any).turnstile?.reset?.(id.current) }); }} /><div ref={box} /></>;
}
