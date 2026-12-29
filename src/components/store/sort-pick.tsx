"use client";
import { Select } from "../ui/select";
/* Kept out of filters.tsx: listing.tsx needs SortPick and filters.tsx needs listing's
   GoLink/useGo, so importing SortPick from filters made a circle and it could resolve
   undefined ("lazy element must resolve to a class or function") depending on load order. */
export const SORTS = [{ v: "popular", l: "Featured" }, { v: "low", l: "Price, low to high" }, { v: "high", l: "Price, high to low" }, { v: "name", l: "Name" }];
export const SortPick = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <div className="min-w-0 flex-1 sm:w-64 sm:flex-none"><Select label="Sort" before="Sort" value={value} onChange={onChange} options={SORTS} className="input !min-h-11 !rounded-full !px-4 font-medium" /></div>;
