import type { Field } from "./sections";
/** Empty values for a new section, so the editor can open it straight away. */
export function blank(fields: Field[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((f) => [f.name, f.kind === "list" || f.kind === "products" ? [] : f.kind === "image" ? null : f.kind === "theme" ? "white" : f.kind === "number" ? f.min : f.kind === "select" ? f.options[0]!.value : ""]));
}
