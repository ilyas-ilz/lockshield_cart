/** Runs before `npm start`. Builds the website again when the code is newer than the last build, so start never shows an old version. */
import { spawnSync } from "node:child_process"; import { existsSync, readdirSync, statSync } from "node:fs"; import { join } from "node:path";
const id = join(process.env.CHECK_DIST || ".next", "BUILD_ID"), built = existsSync(id) ? statSync(id).mtimeMs : 0;
const newest = (p) => { if (!existsSync(p)) return 0; const s = statSync(p); return s.isDirectory() ? Math.max(0, ...readdirSync(p).map((n) => newest(join(p, n)))) : s.mtimeMs; };
if (built && Math.max(...["src", "public", "next.config.ts", "package.json", "postcss.config.mjs"].map(newest)) <= built) process.exit(0);
console.log(built ? "The code changed since the last build. Building the new version, about a minute." : "Building the website for the first time, about a minute.");
process.exit(spawnSync("npx next build", { stdio: "inherit", shell: true }).status ?? 1);
