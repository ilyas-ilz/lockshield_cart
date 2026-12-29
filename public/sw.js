/* Lock Shield Cart service worker.
   Pages: always the newest from the network; a saved copy only when offline. Prices are never served stale to someone online.
   Photos and built files: saved, because their names change when their content changes.
   Never saved: staff pages, orders, forms, API answers. */
const V = "v3", PAGES = "pages-" + V, FILES = "files-" + V, PHOTOS = "photos-" + V, OFFLINE = "/offline.html";
const PRIVATE = /^\/(admin|api|order|checkout|preview|quote)(\/|$)/;
self.addEventListener("install", (e) => e.waitUntil(caches.open(FILES).then((c) => c.addAll([OFFLINE, "/logo.png"])).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (![PAGES, FILES, PHOTOS].includes(k)) await caches.delete(k); if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); await self.clients.claim(); })()));
const fromSaved = new Set();
const trim = async (name, max) => { const c = await caches.open(name), k = await c.keys(); for (const r of k.slice(0, Math.max(0, k.length - max))) await c.delete(r); };
async function saved(req, name, max) { const c = await caches.open(name), hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (r.ok && r.type === "basic") { await c.put(req, r.clone()); trim(name, max); } return r; }
async function page(e, url) {
  try { const r = (await e.preloadResponse) || (await fetch(e.request)); if (r.ok && !r.redirected && r.type === "basic") { const copy = r.clone(); e.waitUntil(caches.open(PAGES).then((c) => c.put(url.pathname, copy)).then(() => trim(PAGES, 40))); } return r; }
  catch { fromSaved.add(e.resultingClientId); const c = await caches.open(PAGES); return (!url.search && (await c.match(url.pathname))) || (url.pathname === "/" && (await c.match("/"))) || (await caches.match(OFFLINE)); }
}
/* A page asks if it came from the saved copy, because phones often claim to be online when they are not. */
self.addEventListener("message", (e) => { if (e.data === "saved?" && e.source && fromSaved.has(e.source.id)) e.source.postMessage("saved"); });
self.addEventListener("fetch", (e) => {
  const r = e.request, url = new URL(r.url); if (r.method !== "GET" || url.origin !== location.origin) return;
  if (r.mode === "navigate") { if (PRIVATE.test(url.pathname)) e.respondWith((async () => { try { return (await e.preloadResponse) || (await fetch(r)); } catch { return caches.match(OFFLINE); } })()); else e.respondWith(page(e, url)); return; }
  if (PRIVATE.test(url.pathname)) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/pwa/") || url.pathname === "/logo.png") e.respondWith(saved(r, FILES, 160));
  else if (url.pathname.startsWith("/media/public/")) e.respondWith(saved(r, PHOTOS, 250));
});
