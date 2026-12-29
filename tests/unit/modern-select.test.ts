import { expect, it } from "vitest";
import { edgeOptionIndex, modernSelectPlacement, nextOptionIndex, typeaheadOptionIndex, type ModernOption } from "@/components/admin/modern-select";

const opts: ModernOption[] = [
  { value: "new", label: "New" },
  { value: "sent", label: "Sent", disabled: true },
  { value: "seen", label: "Seen" },
  { value: "paid", label: "Paid" },
];

it("arrows skip disabled options and wrap at both ends", () => {
  expect(nextOptionIndex(opts, 0, 1)).toBe(2);
  expect(nextOptionIndex(opts, 3, 1)).toBe(0);
  expect(nextOptionIndex(opts, 0, -1)).toBe(3);
  expect(nextOptionIndex(opts, 2, -1)).toBe(0);
  expect(nextOptionIndex(opts, -1, 1)).toBe(0);
  expect(nextOptionIndex(opts, -1, -1)).toBe(3);
  expect(nextOptionIndex([], 0, 1)).toBe(-1);
  expect(nextOptionIndex([{ value: "x", label: "X", disabled: true }], 0, 1)).toBe(-1);
});

it("home and end land on the first and last enabled options", () => {
  expect(edgeOptionIndex(opts, "first")).toBe(0);
  expect(edgeOptionIndex(opts, "last")).toBe(3);
  expect(edgeOptionIndex([{ value: "a", label: "A", disabled: true }, { value: "b", label: "B" }], "first")).toBe(1);
  expect(edgeOptionIndex([], "last")).toBe(-1);
});

it("typeahead matches label starts, skips disabled and cycles repeated letters", () => {
  expect(typeaheadOptionIndex(opts, "pa")).toBe(3);
  expect(typeaheadOptionIndex(opts, "SE")).toBe(2); // "Sent" is disabled, so "Seen" wins
  expect(typeaheadOptionIndex(opts, "s", 2)).toBe(2); // wraps back to the only enabled S option
  expect(typeaheadOptionIndex(opts, "ss", 2)).toBe(2);
  expect(typeaheadOptionIndex(opts, "zzz")).toBe(-1);
  expect(typeaheadOptionIndex(opts, "")).toBe(-1);
  expect(typeaheadOptionIndex([], "a")).toBe(-1);
});

it("menu flips up only when it cannot fit below and there is more room above", () => {
  expect(modernSelectPlacement(400, 100, 300)).toBe("down");
  expect(modernSelectPlacement(120, 500, 300)).toBe("up");
  expect(modernSelectPlacement(120, 90, 300)).toBe("down"); // cramped both ways: stay below and scroll
  expect(modernSelectPlacement(330, 500, 900)).toBe("down"); // height is capped at 320 before deciding
  expect(modernSelectPlacement(310, 500, 900)).toBe("up");
});
