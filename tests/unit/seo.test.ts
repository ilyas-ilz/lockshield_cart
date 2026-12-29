import { expect, it } from "vitest";
import { defaultSettings } from "@/server/default-settings";
import { businessLd, openingHoursSpec, pageMeta, productLd } from "@/server/seo";
it("business schema carries the Abu Hail address, sameAs, geo and hours", () => {
  const ld: any = businessLd(defaultSettings());
  expect(ld.address.streetAddress).toContain("New Al Safiya Building");
  expect(ld.address.streetAddress).not.toContain("Deira");
  expect(ld.address.addressLocality).toBe("Dubai");
  expect(ld.sameAs).toContain("https://lockshield.ae");
  expect(ld.geo).toEqual({ "@type": "GeoCoordinates", latitude: 25.2765, longitude: 55.3459 });
  expect(ld.openingHoursSpecification[0]).toMatchObject({ opens: "09:00", closes: "20:00" });
  expect(ld.openingHoursSpecification[0].dayOfWeek).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]);
});
it("unreadable hours are left out, never guessed", () => expect(openingHoursSpec("Open most days")).toEqual([]));
it("product pages get a Next-safe og:type and a full twitter card", () => {
  const m: any = pageMeta({ title: "Widget", description: "A widget", path: "/product/widget/", type: "product" });
  /* Next throws "Invalid OpenGraph type: product" at runtime, so this must stay "website". */
  expect(m.openGraph.type).toBe("website");
  expect(m.twitter).toMatchObject({ title: "Widget", description: "A widget" });
  expect(m.twitter.images.length).toBe(1);
});
it("product offer seller resolves on the same page", () => {
  const ld: any = productLd({ name: "Widget", slug: "widget", sku: "W1", brand: "Acme", priceFils: 10000, inStock: true, summaryHtml: "", descriptionHtml: "", images: [] }, { pricesIncludeVat: false, companyName: "Lock Shield Cart" });
  expect(ld.offers.seller).toMatchObject({ "@type": "Store", name: "Lock Shield Cart" });
  expect(ld.offers.seller["@id"]).toContain("/#business");
});
