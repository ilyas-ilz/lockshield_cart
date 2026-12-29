import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { Select } from "../ui/select";
type P = { label: string; name: string; error?: string; hint?: string; optional?: boolean; area?: boolean; options?: readonly string[]; icon?: LucideIcon } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">;
/** Example text for the boxes customers fill in. */
const EXAMPLE: Record<string, string> = { name: "Your full name", tel: "05X XXX XXXX", email: "name@company.com", organization: "Company name", "street-address": "Building, street, area" };
/** One labelled input. Errors are tied to the field for screen readers. */
export function Field({ label, name, error, hint, optional, area, options, icon: I, className, ...p }: P) {
  const id = useId(), d = error || hint ? `${id}-d` : undefined, c = { id, name, className: `input ${error ? "field-error border-2 border-bad" : ""}`, "aria-invalid": error ? true : undefined, "aria-describedby": d };
  return <div className={`flex min-w-0 flex-col gap-1.5 ${className ?? ""}`}><label htmlFor={id} className="text-[.9375rem] font-medium">{label}{optional && <span className="font-normal text-mut"> (optional)</span>}</label>
    {area ? <textarea {...c} rows={4} maxLength={p.maxLength ?? 4000} placeholder={p.placeholder} defaultValue={p.defaultValue} key={String(p.defaultValue ?? "")} /> : options ? <Select id={id} name={name} label={label} describedBy={d} invalid={!!error} required={p.required} disabled={p.disabled} defaultValue={p.defaultValue === undefined ? undefined : String(p.defaultValue)} options={[...(optional ? [{ v: "", l: "Not chosen" }] : []), ...options.map((o) => ({ v: o, l: o }))]} /> : I ? <span className="relative block"><I size={19} aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto text-mut" /><input placeholder={EXAMPLE[p.autoComplete ?? ""]} {...p} {...c} className={`${c.className} min-h-13 !pl-11.5`} /></span> : <input placeholder={EXAMPLE[p.autoComplete ?? ""]} {...p} {...c} />}
    {(error || hint) && <p id={d} className={`text-sm ${error ? "font-medium text-bad" : "text-mut"}`}>{error ?? hint}</p>}</div>;
}
