"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/* Server metadata is correct but only lands with the RSC payload, so the tab title
   lags behind a click on slower admin pages. Set the same title optimistically on
   click / route change; Next metadata then overwrites it with the identical text.
   Every entry must exactly match that page's metadata title (the panel layout adds
   " | Lock Shield admin"): the route-change effect below overwrites the server
   title, so a guessed entry here becomes the permanently wrong tab title.
   /admin/password sits outside the panel layout, so it gets no suffix. */
const TITLES: [RegExp, string][] = [
  [/^\/admin\/?$/, "Home"], [/^\/admin\/password\/?$/, "Change password"],
  [/^\/admin\/broadcasts\/.+/, "Group message"], [/^\/admin\/broadcasts\/?$/, "Group messages"],
  [/^\/admin\/automations\/?$/, "Automatic actions"],
  [/^\/admin\/customers\/.+/, "Customer"], [/^\/admin\/customers\/?$/, "Customers"],
  [/^\/admin\/products\/stock\/?$/, "Stock"], [/^\/admin\/products\/prices\/?$/, "Prices from a file"],
  [/^\/admin\/products\/.+/, "Product"], [/^\/admin\/products\/?$/, "Products"],
  [/^\/admin\/categories\/.+/, "Category"], [/^\/admin\/categories\/?$/, "Categories"],
  [/^\/admin\/articles\/.+/, "Guide"], [/^\/admin\/articles\/?$/, "Guides"],
  [/^\/admin\/pages\/new\/?$/, "New page"], [/^\/admin\/pages\/edit\/.+/, "Edit page"],
  [/^\/admin\/pages\/history\/.+/, "Old versions"], [/^\/admin\/pages\/?$/, "Pages"],
  [/^\/admin\/redirects\/?$/, "Old links"], [/^\/admin\/settings\/?$/, "Settings"],
  [/^\/admin\/leads\/new\/?$/, "Add enquiry"], [/^\/admin\/leads\/.+/, "Enquiry"], [/^\/admin\/leads\/?$/, "Enquiries"],
  [/^\/admin\/inbox\/.+/, "WhatsApp chat"], [/^\/admin\/inbox\/?$/, "WhatsApp chats"],
  [/^\/admin\/lead-desk\/?$/, "Enquiries without an owner"], [/^\/admin\/carts\/?$/, "Unfinished carts"],
  [/^\/admin\/orders\/.+/, "Order"], [/^\/admin\/orders\/?$/, "Orders"],
  [/^\/admin\/quotes\/new\/?$/, "New quotation"], [/^\/admin\/quotes\/.+/, "Quotation"], [/^\/admin\/quotes\/?$/, "Quotations"],
  [/^\/admin\/invoices\/new\/?$/, "New invoice"], [/^\/admin\/invoices\/.+/, "Invoice"], [/^\/admin\/invoices\/?$/, "Invoices"],
  [/^\/admin\/tasks\/new\/?$/, "New task"], [/^\/admin\/tasks\/.+/, "Task"], [/^\/admin\/tasks\/?$/, "Tasks"],
  [/^\/admin\/staff\/.+/, "Staff member"], [/^\/admin\/staff\/?$/, "Staff"], [/^\/admin\/team\/?$/, "Team"],
  [/^\/admin\/reports\/?$/, "Reports"], [/^\/admin\/notices\/?$/, "Alerts"], [/^\/admin\/search\/?$/, "Search"],
  [/^\/admin\/audit\/?$/, "Change history"], [/^\/admin\/account\/?$/, "My account"],
];
const titleFor = (path: string) => { const hit = TITLES.find(([re]) => re.test(path)); return hit ? (hit[1] === "Change password" ? hit[1] : `${hit[1]} | Lock Shield admin`) : null; };

export function TitleSync() {
  const pathname = usePathname(), pending = useRef<{ from: string; prev: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  useEffect(() => { if (pending.current) { clearTimeout(pending.current.timer); pending.current = null; } const t = pathname && titleFor(pathname); if (t) document.title = t; }, [pathname]);
  useEffect(() => {
    const norm = (p: string) => p.replace(/\/?$/, "/");
    const go = (path: string) => {
      const t = titleFor(path), from = norm(location.pathname);
      if (!t || norm(path) === from) return; // hash / query-only links keep this page's title
      const prev = pending.current?.from === from ? pending.current.prev : document.title;
      if (pending.current) clearTimeout(pending.current.timer);
      document.title = t;
      /* The capture-phase click runs before any guard that may cancel the navigation,
         and a failed navigation never changes the pathname: if we are still on the old
         page after 6s, put its title back. A slower navigation re-sets it on arrival
         via the route-change effect, and a router.refresh() of the old page landing
         meanwhile simply restores the old title early. */
      pending.current = { from, prev, timer: setTimeout(() => { if (norm(location.pathname) === from && document.title === t) document.title = prev; pending.current = null; }, 6000) };
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || typeof a.href !== "string" || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin === location.origin) go(url.pathname);
    };
    const onSubmit = (e: SubmitEvent) => { // plain GET forms (the header search) navigate without a link click
      const f = e.target as HTMLFormElement, action = f.getAttribute?.("action");
      if (!action || (f.method && f.method.toLowerCase() !== "get") || (f.target && f.target !== "_self")) return;
      const url = new URL(action, location.href);
      if (url.origin === location.origin) go(url.pathname);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("submit", onSubmit, true); if (pending.current) clearTimeout(pending.current.timer); };
  }, []);
  return null;
}
