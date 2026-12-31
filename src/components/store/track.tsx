"use client";
import { useEffect } from "react";
const KEY = "lsc-from";
/** The address of an order or quotation opens it, so it never goes into a report. */
const here = () => location.pathname.replace(/^\/(order|quote)\/.+/, "/$1/");
/** Remembers where this visit started, so staff can see which page or campaign brought the lead. */
export function Track() {
  useEffect(() => {
    try { if (!sessionStorage.getItem(KEY)) { const q = new URLSearchParams(location.search), r = document.referrer; sessionStorage.setItem(KEY, JSON.stringify({ landing: here(), referrer: r && !r.startsWith(location.origin) ? r.split("?")[0] : undefined, source: q.get("utm_source") ?? (q.has("gclid") ? "Google Ads" : undefined), medium: q.get("utm_medium") ?? undefined, campaign: q.get("utm_campaign") ?? undefined, term: q.get("utm_term") ?? undefined })); } } catch { /* storage blocked */ }
    const ga = (name: string, params: Record<string, string>) => { try { (window as any).gtag?.("event", name, { ...params, page_path: here() }); } catch { /* analytics blocked */ } };
    const f = (e: MouseEvent) => {
      const t = e.target as Element, wa = t.closest?.("[data-wa]"), link = t.closest?.("a[href]") as HTMLAnchorElement | null;
      if (wa) { navigator.sendBeacon("/api/click/", JSON.stringify({ place: wa.getAttribute("data-wa"), page: here() })); ga("whatsapp_click", { place: wa.getAttribute("data-wa") ?? "" }); }
      else if (link?.getAttribute("href")?.startsWith("tel:")) ga("call_click", {});
      else if (link && new URL(link.href).pathname.startsWith("/request-a-quote")) ga("quote_click", {});
    };
    const submit = (e: SubmitEvent) => { const form = e.target as HTMLFormElement, kind = form.querySelector<HTMLInputElement>('input[name="kind"]')?.value; if (kind) ga("form_submit", { form_kind: kind }); };
    document.addEventListener("click", f); document.addEventListener("submit", submit, true);
    return () => { document.removeEventListener("click", f); document.removeEventListener("submit", submit, true); };
  }, []);
  return null;
}
export function visitFrom() { try { return JSON.stringify({ ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}"), page: here() }); } catch { return "{}"; } }
