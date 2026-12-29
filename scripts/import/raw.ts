import { existsSync, readFileSync } from "node:fs";
export const raw = <T = any>(name: string): T => JSON.parse(readFileSync(`data/raw/${name}.json`, "utf8"));
export const rawProducts = () => Array.from({ length: 40 }, (_, i) => `products-${i + 1}`).filter((n) => existsSync(`data/raw/${n}.json`)).flatMap((n) => raw(n));
export const sitePath = (url: string) => decodeURIComponent(new URL(url).pathname).replace(/^\/|\/$/g, "");
