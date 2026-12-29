import { mkdirSync, writeFileSync } from "node:fs";
import { client } from "@/server/db";
import { ensureIndexes } from "@/server/indexes";
import { importCatalogue } from "./products";
import { importProductImages } from "./product-images";
import { importArticles } from "./content";
import { seedPages, seedSettings } from "./seed-pages";
import { seedRedirects } from "./redirects";
import { seedCategoryText } from "./seed-category-text";
import { mixShelf } from "@/server/repos/shelf";
import { failed } from "./images";
const only = process.argv.slice(2), want = (n: string) => !only.length || only.includes(n);
await ensureIndexes();
if (want("catalogue")) { const { report, ...r } = await importCatalogue(); mkdirSync(".data", { recursive: true }); writeFileSync(".data/import-report.csv", report.join("\n")); console.log("catalogue", r, "report lines", report.length - 1); }
if (want("pages")) { await seedSettings(); console.log("pages", await seedPages(), "redirects", await seedRedirects(), "category texts", await seedCategoryText()); }
if (want("articles")) console.log("articles", await importArticles());
if (want("images")) console.log("images", await importProductImages());
if (want("catalogue") || want("images")) console.log("shelf order", await mixShelf());
if (failed.length) writeFileSync(".data/failed-images.txt", failed.join("\n"));
await client.close();
