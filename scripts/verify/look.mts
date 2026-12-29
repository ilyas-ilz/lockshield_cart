/** Opens pages at phone and desktop width, saves pictures and reports layout problems.
 *  npx tsx scripts/verify/look.mts "" shop/ services/  (no leading slash: Git Bash rewrites it) [--cookie name=value] [--only m|d] */
import { chromium } from "playwright-core";
const args = process.argv.slice(2), opt = (k: string) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]!; };
const cookie = opt("--cookie"), as = opt("--as"), only = opt("--only"), items = opt("--cart"), base = process.env.BASE ?? "http://localhost:3100";
const b = await chromium.launch({ channel: "chrome" }), sizes = ([["m", 390, 844], ["d", 1440, 900]] as const).filter((s) => !only || s[0] === only);
const jobs = args.map((a) => "/" + a.replace(/^\//, "")).flatMap((u) => sizes.map((s) => ({ u, s }))); let bad = 0;
const work = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) {
  const { u, s: [k, width, height] } = j, c = await b.newContext({ viewport: { width, height }, reducedMotion: "reduce", hasTouch: k === "m", ...(as && { storageState: `.data/state-${as}.json` }) }); if (cookie) { const i = cookie.indexOf("="); await c.addCookies([{ name: cookie.slice(0, i), value: cookie.slice(i + 1), url: base }]); }
  if (items) await c.addInitScript((v) => localStorage.setItem("lsc-cart", JSON.stringify(v.split(",").map((id) => ({ id: Number(id), qty: 4 })))), items);
  const p = await c.newPage(), errs: string[] = []; p.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); }); p.on("pageerror", (e) => errs.push("PAGE " + e.message.slice(0, 300)));
  try {
    const r = await p.goto(base + u, { waitUntil: "load", timeout: 45000 });
    if (items) await p.getByText("Summary").waitFor();
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 25)); } scrollTo(0, 0); });
    await p.waitForFunction(() => [...document.images].every((i) => i.complete), undefined, { timeout: 8000 }).catch(() => {});
    const f = await p.evaluate(() => { const W = innerWidth, out: string[] = []; if (document.documentElement.scrollWidth > W) out.push("sideways " + document.documentElement.scrollWidth + " " + [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 1 && !e.closest(".no-bar,.overflow-x-auto,.overflow-hidden,.sr-only,table"); }).slice(0, 3).map((e) => e.tagName + "." + String((e as any).className).slice(0, 60)).join(" | "));
      const h1 = document.querySelectorAll("h1").length; if (h1 !== 1) out.push("h1 x" + h1); const broken = [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src); if (broken.length) out.push("broken " + broken.slice(0, 3));
      if (W < 500) { const s = [...document.querySelectorAll<HTMLElement>("a,button,select,summary,input:not([type=hidden])")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.height < 32 && !e.closest("p,.prose,h2,h3,label,.sr-only") && getComputedStyle(e).visibility !== "hidden"; }); if (s.length) out.push("small " + s.slice(0, 4).map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 25)).join(" | ")); }
      const ids = [...document.querySelectorAll("input:not([type=hidden]),select,textarea")].filter((e) => !(e as any).labels?.length && !e.getAttribute("aria-label") && !e.getAttribute("aria-hidden")); if (ids.length) out.push("unlabelled " + ids.length); return out; });
    const name = `.data/shots/${(u.replace(/[?#].*/, "").replace(/^\/|\/$/g, "").replace(/\//g, "_") || "home") + (u.split("?")[1] ?? "").replace(/[^a-z0-9]+/gi, "-").slice(0, 30)}-${k}.png`; await p.screenshot({ path: name, fullPage: true });
    const all = [...f, ...new Set(errs)]; if (all.length) bad++; console.log(r!.status(), k, u, all.length ? "-> " + all.join("; ") : "ok");
  } catch (e) { bad++; console.log("FAIL", k, u, (e as Error).message.slice(0, 200)); } await c.close();
} };
await Promise.all(Array.from({ length: 6 }, work)); await b.close(); console.log(bad ? `${bad} with notes` : "all clean");
