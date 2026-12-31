"use client";
import Script from "next/script";
import { useRef } from "react";
/** The Cloudflare check that keeps robots out. Drawn each time a form appears, also when the visitor came here from another form. Its answer is in the hidden field "cf-turnstile-response". */
export function HumanCheck({ siteKey }: { siteKey?: string }) {
  const box = useRef<HTMLDivElement>(null); if (!siteKey) return null;
  return <><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="lazyOnload" onReady={() => { if (box.current && !box.current.childElementCount) (window as any).turnstile?.render(box.current, { sitekey: siteKey, size: "flexible" }); }} /><div ref={box} /></>;
}
