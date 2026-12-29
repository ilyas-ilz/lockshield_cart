import sanitizeHtml, { type Tag } from "sanitize-html";
import { decode } from "he";

export const text = (html: string) => decode(sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })).replace(/\s+/g, " ").trim();
const HOST = /^https?:\/\/(www\.)?lockshieldcart\.com/i;

/** Internal links become site-relative with a trailing slash. Unsafe schemes are dropped by the sanitiser. */
export function siteHref(href: string) {
  let h = href.trim().replace(HOST, "");
  if (h === "" || /^\/?\\|[\u0000-\u001f]/.test(h)) h = "/"; // browsers read "/\\site" as another website
  if (h.startsWith("/") && !h.startsWith("//") && !/[?#]/.test(h) && !h.endsWith("/") && !/\.[a-z0-9]{2,5}$/i.test(h)) h += "/";
  return h;
}
/** Safe article and page HTML. `image` maps an old image address to its new one, or null to drop it. */
export function cleanHtml(html: string, image: (src: string) => string | null = () => null) {
  return sanitizeHtml(html.replace(/\[\/?[a-z_]+[^\]]*\]/gi, ""), {
    allowedTags: ["p", "h2", "h3", "h4", "ul", "ol", "li", "strong", "em", "b", "i", "br", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "a", "img", "figure", "figcaption"],
    allowedAttributes: { a: ["href", "rel"], img: ["src", "alt", "width", "height", "loading"], th: ["scope"] },
    allowedSchemes: ["https", "mailto", "tel"], allowProtocolRelative: false,
    nonTextTags: ["script", "style", "textarea", "option", "noscript", "form", "button", "svg"],
    transformTags: {
      h1: "h2",
      a: (_, a) => ({ tagName: "a", attribs: { href: siteHref(a.href ?? "/") } }),
      img: (_, a): Tag => { const src = a["data-src"] ?? a.src ?? "", to = src.startsWith("/media/") ? src : image(src); return to ? { tagName: "img", attribs: { src: to, alt: a.alt ?? "", loading: "lazy" } } : { tagName: "span", attribs: {} }; },
    },
    exclusiveFilter: (f) => (/^(h2|h3|h4|p|li|figure|a|strong)$/.test(f.tag) && !f.text.trim() && !f.mediaChildren.length),
  }).replace(/<p>\s*(<a[^>]*>)?\s*Add to Wishlist\s*(<\/a>)?\s*<\/p>|Add to Wishlist/gi, "").replace(/<a[^>]*>\s*<\/a>/g, "").replace(/(\s*\n\s*)+/g, "\n").trim();
}
