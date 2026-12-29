import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { putImage } from "@/server/media";
import type { Image } from "@/server/types";

const CACHE = ".data/downloads", done = new Map<string, Promise<Image | null>>();
export const failed: string[] = [];
/** Downloads once from the current site, keeps the original, and stores resized copies. */
export function fetchImage(src: string, alt: string): Promise<Image | null> {
  const url = new URL(src, "https://www.lockshieldcart.com");
  if (!/(^|\.)lockshieldcart\.com$/.test(url.hostname)) return Promise.resolve(null);
  const old = done.get(url.href); if (old) return old.then((i) => i && { ...i, alt });
  const job = (async () => {
    const f = `${CACHE}/${createHash("sha1").update(url.href).digest("hex")}`;
    try {
      let body: Buffer;
      if (existsSync(f)) body = await readFile(f);
      else {
        const r = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        if (!r.ok || !/^image\//.test(r.headers.get("content-type") ?? "")) throw new Error(String(r.status));
        body = Buffer.from(await r.arrayBuffer()); await mkdir(CACHE, { recursive: true }); await writeFile(f, body);
      }
      return await putImage(body, alt);
    } catch (e) { failed.push(`${url.href} ${(e as Error).message}`); return null; }
  })();
  done.set(url.href, job); return job;
}
export async function pool<T>(items: T[], n: number, work: (x: T, i: number) => Promise<void>) {
  let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await work(items[k]!, k); } }));
}
