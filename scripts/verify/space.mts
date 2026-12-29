// read-only: photographs pages and measures blank space. args: BASE, STATE(optional storageState), OUT, list of name=path
import { chromium } from "playwright-core"; import sharp from "sharp"; import { mkdirSync } from "node:fs";
const BASE = process.env.BASE!, OUT = process.env.OUT!; mkdirSync(OUT, { recursive: true });
const widths = (process.env.W || "390,1440,1920").split(",").map(Number);
const b = await chromium.launch({ channel: "chrome" });
const jobs = process.argv.slice(2).flatMap((x) => widths.map((w) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1), w] as const));
const run = async () => { for (let j; (j = jobs.shift()); ) { const [name, path, w] = j;
  const h = w < 500 ? 844 : w < 1500 ? 900 : 1000;
  const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", isMobile: w < 500, hasTouch: w < 500, ...(process.env.STATE ? { storageState: process.env.STATE } : {}) });
  await c.addInitScript("globalThis.__name=(f)=>f"); const p = await c.newPage();
  try { const r = await p.goto(BASE + path, { waitUntil: "load", timeout: 60000 }); 
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 90)); } scrollTo(0, 0); }); await p.waitForTimeout(500);
    const f = `${OUT}/${name}-${w}.png`; const m = await p.evaluate(() => { const vis = (e: Element) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; };
      const cards = new Set([...document.querySelectorAll('main a[href^="/product/"]')].filter(vis).map((a) => a.getAttribute("href")));
      const main = document.querySelector("main"); const kids = [...document.querySelectorAll("main section, main > div > section")].map((s) => { const cs = getComputedStyle(s), r = s.getBoundingClientRect(); return `${Math.round(r.height)}(${parseInt(cs.paddingTop)}/${parseInt(cs.paddingBottom)}) ${(s.querySelector("h1,h2,h3")?.textContent || "").slice(0, 26)}`; });
      return { cards: cards.size, total: document.documentElement.scrollHeight, foot: document.querySelector("footer")?.getBoundingClientRect().height | 0, main: main?.getBoundingClientRect().height | 0, over: document.documentElement.scrollWidth - innerWidth, kids }; });
    await p.screenshot({ path: f, fullPage: true });
    const { data, info } = await sharp(f).greyscale().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height; const bands: string[] = []; let s = -1; const C = 20; let blank = 0, cells = 0, fold = 0, foldc = 0;
    for (let y = 0; y <= H; y++) { let flat = false; if (y < H) { let a = 255, z = 0; for (let x = 0; x < W - 16; x++) { const v = data[y * W + x]; if (v < a) a = v; if (v > z) z = v; } flat = z - a < 5; } if (flat && s < 0) s = y; if (!flat && s >= 0) { if (y - s >= (w < 500 ? 44 : 56)) bands.push(`${s}:${y - s}`); s = -1; } }
    for (let y = 0; y + C <= H; y += C) for (let x = 0; x + C <= W; x += C) { let a = 255, z = 0; for (let yy = y; yy < y + C; yy += 2) for (let xx = x; xx < x + C; xx += 2) { const v = data[yy * W + xx]; if (v < a) a = v; if (v > z) z = v; } const e = z - a < 6 ? 1 : 0; blank += e; cells++; if (y < h) { fold += e; foldc++; } }
    console.log(`${name}@${w} ${r!.status()} tall ${m.total} (${(m.total / h).toFixed(1)} screens) footer ${m.foot} blank ${Math.round(100 * blank / cells)}% first-screen-blank ${Math.round(100 * fold / foldc)}% products-in-first-screen ${m.cards}${m.over > 0 ? " OVERFLOW " + m.over : ""}\n   bands ${bands.join(" ") || "-"}${process.env.KIDS ? "\n   " + m.kids.join(" | ") : ""}`);
  } catch (e) { console.log(name, w, "ERR", String(e).slice(0, 120)); } await c.close(); } };
await Promise.all([run(), run(), run(), run()]); await b.close();
