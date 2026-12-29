/**
 * Launch safeguards for addresses that must not be promoted to search engines
 * while the owner decides their final handling (301 vs noindex vs keep):
 * - test pages/articles ("test", "test-…") left over from the old site;
 * - duplicate articles whose slug is another live article's slug plus "-2"
 *   (WordPress created these when a title was reused);
 * - internal /services/ pages: services live on lockshield.ae and the shop
 *   menus already send people there, so these are kept out of the sitemap and
 *   llms.txt. They are NOT noindexed or redirected here — that choice, and the
 *   final 301-vs-noindex call for the duplicates, is the owner's.
 */
export const isTestSlug = (slug: string) => slug === "test" || slug.startsWith("test-");
/** The slug a "-2" duplicate shadows, or null when this is not that pattern. */
export const duplicateBase = (slug: string) => (/^(.+)-2$/.test(slug) ? slug.slice(0, -2) : null);
/** True when `slug` is a test slug or a "-2" copy of a slug in `live`. */
export const isHeldBack = (slug: string, live: ReadonlySet<string>) => {
  if (isTestSlug(slug)) return true;
  const base = duplicateBase(slug);
  return base !== null && live.has(base);
};
export const isServicesPath = (path: string) => path === "services" || path.startsWith("services/");
