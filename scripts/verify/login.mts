/** Signs in each test account through the real form and saves the session for look.mts. */
import { readFileSync } from "node:fs"; import { chromium } from "playwright-core";
const base = process.env.BASE ?? "http://localhost:3100", staff = JSON.parse(readFileSync(".data/staff.json", "utf8")), b = await chromium.launch({ channel: "chrome" });
for (const [r, a] of Object.entries<any>(staff)) { const c = await b.newContext(), p = await c.newPage(); await p.goto(base + "/admin/login/"); await p.getByLabel("Email").fill(a.email); await p.getByLabel("Password", { exact: true }).fill(a.password); await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL((u) => u.pathname === "/admin/", { timeout: 30000 }).catch(async () => console.log("FAIL", r, p.url(), (await p.locator("body").innerText()).slice(0, 300))); await c.storageState({ path: `.data/state-${r}.json` }); console.log(r, new URL(p.url()).pathname); await c.close(); }
await b.close();
