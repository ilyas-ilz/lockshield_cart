import { toFils } from "./money";
/** Splits comma, semicolon or tab files, with quotes. */
export function readCsv(text: string): string[][] {
  const t = text.replace(/^\ufeff/, ""), head = t.split("\n", 1)[0] ?? "", sep = [";", "\t", ","].sort((a, b) => head.split(b).length - head.split(a).length)[0]!, rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]!; if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; } else if (c === '"' && !cell) q = true; else if (c === sep) { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell.replace(/\r$/, "")); rows.push(row); } return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}
export type PriceRow = { line: number; key: { id: number } | { sku: string }; priceFils?: number | null; wasFils?: number | null; inStock?: boolean };
/** Needs a header row with "id" or "part number", and any of price, old price, in stock. An empty price cell changes nothing; "ask" removes the price. */
export function readPrices(text: string): { rows: PriceRow[]; errors: string[] } {
  const all = readCsv(text), errors: string[] = [], rows: PriceRow[] = [], h = (all[0] ?? []).map((x) => x.toLowerCase()), at = (...n: string[]) => h.findIndex((x) => n.includes(x)), id = at("id", "product id"), sku = at("part number", "sku", "code"), price = at("price", "price aed", "new price"), was = at("old price", "was", "price before"), stock = at("in stock", "stock");
  if (id < 0 && sku < 0) return { rows, errors: ["The first row needs a column named “ID” or “Part number”"] }; if (price < 0 && was < 0 && stock < 0) return { rows, errors: ["The first row needs a column named “Price”, “Old price” or “In stock”"] }; if (all.length > 5001) return { rows, errors: ["Use at most 5,000 rows at a time"] };
  const seen = new Set<string>(), fils = (v: string | undefined, what: string, line: number) => { if (!v) return undefined; if (/^(ask|none|-)$/i.test(v)) return null; const f = toFils(v); if (f === null || f === 0) { errors.push(`Row ${line}: “${v}” is not a valid ${what}`); return undefined; } return f; };
  all.slice(1).forEach((r, i) => { const line = i + 2, n = id >= 0 ? r[id] : "", s = sku >= 0 ? r[sku] : ""; if (!n && !s) { errors.push(`Row ${line}: no ID or part number`); return; } if (n && !/^\d+$/.test(n)) { errors.push(`Row ${line}: “${n}” is not a product ID`); return; } const k = n ? `#${n}` : s!; if (seen.has(k)) { errors.push(`Row ${line}: ${k} is listed twice`); return; } seen.add(k); const st = stock >= 0 ? r[stock]?.toLowerCase() : ""; if (st && !["yes", "no", "1", "0"].includes(st)) errors.push(`Row ${line}: write yes or no for stock`);
    const p = fils(price >= 0 ? r[price] : "", "price", line), w = fils(was >= 0 ? r[was] : "", "old price", line); rows.push({ line, key: n ? { id: Number(n) } : { sku: s! }, ...(p !== undefined && { priceFils: p }), ...(w !== undefined && { wasFils: w }), ...(st && ["yes", "no", "1", "0"].includes(st) && { inStock: st === "yes" || st === "1" }) }); });
  return { rows, errors };
}
