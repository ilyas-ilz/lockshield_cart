import type { Settings } from "./types";
/** The settings of a new shop. They are also used while the database is still empty, so the website and the staff pages open anyway. `link` finds the category for a menu word. */
export const defaultSettings = (link: (word: string) => string = () => "/shop/"): Settings => {
  const s: Settings = {
    _id: "site", companyName: "Lock Shield Cart", legalName: "", trn: "", address: "Office G69, Ground Floor, New Al Safiya Building, Opposite Abu Hail Metro Station, Abu Hail, Dubai, UAE", mapUrl: "https://www.google.com/maps/search/?api=1&query=Lock+Shield+New+Al+Safiya+Building+Abu+Hail+Dubai", hours: "Mon to Fri 9 am to 8 pm, Sat 10 am to 5 pm", email: "info@lockshieldcart.com",
    whatsapp: "+971545815314", phone2: "+971549985432", office: "+97145703455", vatBps: 500, pricesIncludeVat: false, vatConfirmed: false, defaultMarginBps: 2500, showStockQtyDefault: false, defaultLowStockAt: 5, freeDeliveryFromFils: 100000, deliveryFils: null, bankDetails: "", replyMinutes: 30, returnMinutes: 120, autoShare: false,
    announcement: "", productPoints: ["Free delivery over AED 1,000", "1-year warranty", "No online payment, we confirm first"],
    headerMenu: [{ label: "Shop", href: "/shop/" }, { label: "Guides", href: "/blog/" }, { label: "Bulk orders", href: "/request-a-quote/" }], /* services live on lockshield.ae; the red bar adds that link itself */
    footerTitle: "Tell us about your building. We will send the list.",
    footerMenus: [
      { title: "Shop", links: [{ label: "Fire alarm", href: "@fire-alarm" }, { label: "Extinguishers", href: "@fire-extinguisher" }, { label: "Fire fighting", href: "@fire-fighting" }, { label: "Emergency lights", href: "@emergency" }, { label: "Batteries", href: "@batter" }] },
      { title: "Services at lockshield.ae", links: [{ label: "Refilling", href: "https://lockshield.ae" }, { label: "Hydrostatic testing", href: "https://lockshield.ae" }, { label: "Annual maintenance", href: "https://lockshield.ae" }, { label: "Fit-out works", href: "https://lockshield.ae" }] },
      { title: "Help", links: [{ label: "Request a quote", href: "/request-a-quote/" }, { label: "Returns policy", href: "/refund-and-returns-policy/" }, { label: "Buying guides", href: "/blog/" }, { label: "Contact", href: "/contact/" }, { label: "Privacy policy", href: "/privacy-policy/" }] },
    ],
  };
  for (const m of s.footerMenus) for (const l of m.links) if (l.href.startsWith("@")) l.href = link(l.href.slice(1));
  return s;
};
