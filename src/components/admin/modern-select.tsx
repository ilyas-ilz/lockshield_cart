"use client";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";

export type ModernOption = { value: string; label: string; hint?: string; disabled?: boolean };

/** Index of the next enabled option in `direction` (1 or -1), wrapping around the ends. -1 when nothing is enabled. */
export function nextOptionIndex(options: ModernOption[], current: number, direction: 1 | -1): number {
  const n = options.length;
  if (!n) return -1;
  const start = current < 0 || current >= n ? (direction === 1 ? -1 : 0) : current;
  for (let step = 1; step <= n; step++) {
    const i = (((start + direction * step) % n) + n) % n;
    if (!options[i]!.disabled) return i;
  }
  return -1;
}

/** First or last enabled option index, or -1 when nothing is enabled. */
export function edgeOptionIndex(options: ModernOption[], edge: "first" | "last"): number {
  if (edge === "first") return options.findIndex((o) => !o.disabled);
  for (let i = options.length - 1; i >= 0; i--) if (!options[i]!.disabled) return i;
  return -1;
}

/**
 * Typeahead: first enabled option whose label starts with `query` (case-insensitive),
 * searching from just after `current` and wrapping. A query of one repeated letter
 * ("sss") cycles through options starting with that letter, like a native select.
 */
export function typeaheadOptionIndex(options: ModernOption[], query: string, current = -1): number {
  const q = query.trim().toLowerCase();
  if (!q || !options.length) return -1;
  const repeated = q.length > 1 && [...q].every((c) => c === q[0]);
  const needle = repeated ? q[0]! : q;
  const from = repeated || current >= 0 ? current : -1;
  for (let step = 1; step <= options.length; step++) {
    const i = (((from + step) % options.length) + options.length) % options.length;
    const o = options[i]!;
    if (!o.disabled && o.label.trim().toLowerCase().startsWith(needle)) return i;
  }
  return -1;
}

/** Flip the menu above the button only when it would not fit below and there is more room above. */
export function modernSelectPlacement(spaceBelow: number, spaceAbove: number, menuHeight: number): "up" | "down" {
  const needed = Math.min(Math.max(menuHeight, 0), 320);
  if (spaceBelow >= needed) return "down";
  return spaceAbove > spaceBelow ? "up" : "down";
}

type Props = {
  name?: string;
  value?: string;
  defaultValue?: string;
  options: ModernOption[];
  onChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  ariaLabel?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
};

/**
 * Shared modern dropdown for admin screens. Labels are shown exactly as the caller
 * passes them (capitalisation is the caller's job). With `name` it renders a hidden
 * input so plain forms and GET filter forms submit the chosen value. Keyboard:
 * arrows, Home/End, PageUp/PageDown, Enter/Space, Escape, Tab and typeahead.
 */
export function ModernSelect({ name, value, defaultValue, options, onChange, placeholder, className = "", buttonClassName = "", ariaLabel, required, disabled, id }: Props) {
  const uid = useId().replace(/:/g, "");
  const baseId = id ?? `modern-select-${uid}`;
  const listId = `${baseId}-listbox`;
  const optionId = (i: number) => `${baseId}-option-${i}`;
  // No placeholder and no default: preselect the first enabled option, like a native select.
  const initial = useRef(defaultValue ?? (placeholder !== undefined ? "" : options.find((o) => !o.disabled)?.value ?? ""));
  const [own, setOwn] = useState(initial.current);
  const cur = value ?? own;
  const selectedIndex = options.findIndex((o) => o.value === cur);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const typed = useRef({ s: "", t: 0 });

  const close = (focusBack = true) => { setOpen(false); if (focusBack) btn.current?.focus({ preventScroll: true }); };
  const openMenu = (edge?: "first" | "last") => {
    if (disabled) return;
    setActive(selectedIndex >= 0 && !options[selectedIndex]!.disabled ? selectedIndex : edgeOptionIndex(options, edge ?? "first"));
    setOpen(true);
  };
  const pick = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    setOwn(o.value);
    close();
    if (o.value !== cur) onChange?.(o.value);
  };
  const moveBy = (delta: number) => {
    const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
    if (!enabled.length) return;
    const at = Math.max(0, enabled.indexOf(active));
    setActive(enabled[Math.min(enabled.length - 1, Math.max(0, at + delta))]!);
  };

  // Form reset puts the starting value back, like a native select.
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const onReset = () => setOwn(initial.current);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  // Keep the highlighted option visible while arrowing through a long list.
  useEffect(() => {
    if (open && active >= 0) menu.current?.querySelector(`[data-modern-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  // The menu is a popover (top layer) so overflow-hidden admin panels cannot clip it.
  // It is positioned by hand: under the button, flipping above near the viewport bottom.
  useLayoutEffect(() => {
    const p = menu.current, b = btn.current;
    if (!open || !p || !b) return;
    const place = () => {
      const r = b.getBoundingClientRect();
      const w = Math.min(Math.max(r.width, 220), Math.max(160, innerWidth - 24));
      p.style.width = `${w}px`;
      p.style.left = `${Math.max(12, Math.min(r.left, innerWidth - w - 12))}px`;
      p.style.maxHeight = "320px";
      const below = innerHeight - r.bottom - 18, above = r.top - 18;
      const up = modernSelectPlacement(below, above, p.scrollHeight) === "up";
      p.dataset.placement = up ? "up" : "down";
      p.style.maxHeight = `${Math.max(120, Math.min(320, up ? above : below))}px`;
      if (up) { p.style.top = "auto"; p.style.bottom = `${innerHeight - r.top + 6}px`; }
      else { p.style.bottom = "auto"; p.style.top = `${r.bottom + 6}px`; }
    };
    p.showPopover?.();
    place();
    const onScroll = (e: Event) => { if (!p.contains(e.target as Node)) place(); };
    const onOutside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!p.contains(t) && !b.contains(t)) setOpen(false);
    };
    addEventListener("resize", place);
    addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", onOutside);
    return () => {
      removeEventListener("resize", place);
      removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onOutside);
      if (p.matches(":popover-open")) p.hidePopover();
    };
  }, [open]);

  const keys = (e: ReactKeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (e.key === "ArrowDown") { e.preventDefault(); openMenu("first"); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); openMenu("last"); return; }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMenu(); return; }
    } else {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => nextOptionIndex(options, a, 1)); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => nextOptionIndex(options, a, -1)); return; }
      if (e.key === "Home") { e.preventDefault(); setActive(edgeOptionIndex(options, "first")); return; }
      if (e.key === "End") { e.preventDefault(); setActive(edgeOptionIndex(options, "last")); return; }
      if (e.key === "PageDown") { e.preventDefault(); moveBy(10); return; }
      if (e.key === "PageUp") { e.preventDefault(); moveBy(-10); return; }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === "Tab") { setOpen(false); return; }
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = typed.current, now = Date.now();
      t.s = (now - t.t > 700 ? "" : t.s) + e.key.toLowerCase();
      t.t = now;
      const i = typeaheadOptionIndex(options, t.s, open ? active : selectedIndex);
      if (i >= 0) { if (open) setActive(i); else pick(i); }
    }
  };

  return (
    <span ref={root} className={`modern-select ${className}`} onKeyDown={keys}>
      {name && (
        <input
          name={name}
          value={cur}
          required={required}
          disabled={disabled}
          onChange={() => {}}
          onFocus={() => btn.current?.focus()}
          tabIndex={-1}
          aria-hidden="true"
          className="modern-select-native"
        />
      )}
      <button
        ref={btn}
        id={baseId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        className={`modern-select-button ${buttonClassName}`}
      >
        <span className={`modern-select-value${selected || cur ? "" : " modern-select-placeholder"}`}>{selected?.label ?? (cur || placeholder || "Choose")}</span>
        <ChevronDown size={18} aria-hidden className="modern-select-chevron" />
      </button>
      {open && (
        <div ref={menu} popover="manual" className="modern-select-menu">
          <ul id={listId} role="listbox" aria-label={ariaLabel} className="modern-select-list">
            {options.map((o, i) => {
              const isSelected = o.value === cur;
              return (
                <li
                  key={`${o.value}-${i}`}
                  id={optionId(i)}
                  data-modern-index={i}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={o.disabled || undefined}
                  onPointerMove={(e) => { if (e.pointerType === "mouse" && !o.disabled && i !== active) setActive(i); }}
                  onClick={(e) => { e.preventDefault(); pick(i); }}
                  className={`modern-select-option${i === active ? " modern-select-option-active" : ""}${isSelected ? " modern-select-option-selected" : ""}${o.disabled ? " modern-select-option-disabled" : ""}`}
                >
                  <span className="modern-select-option-text">
                    <span className="modern-select-option-label">{o.label}</span>
                    {o.hint && <span className="modern-select-option-hint">{o.hint}</span>}
                  </span>
                  {isSelected && <Check size={18} aria-hidden className="modern-select-check" />}
                </li>
              );
            })}
            {!options.length && <li aria-disabled="true" className="modern-select-option modern-select-option-disabled">No options</li>}
          </ul>
        </div>
      )}
    </span>
  );
}
