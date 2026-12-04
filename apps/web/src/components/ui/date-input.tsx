"use client";
import { useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "./cn";

/** YYYY-MM-DD → DD/MM/YYYY (empty for anything else). */
export function isoToDmy(v: string | null | undefined): string {
  const m = v ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

type Props = {
  name?: string;
  id?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  invalid?: boolean;
  placeholder?: string;
  "aria-label"?: string;
};

/**
 * Date field shown as DD/MM/YYYY whatever the browser's language. Clicking it opens the
 * browser's calendar; the value (and the submitted form value) stays ISO YYYY-MM-DD.
 */
export function DateInput({ name, id, value, defaultValue, onChange, min, max, required, disabled, className, invalid, placeholder = "DD/MM/YYYY", "aria-label": ariaLabel }: Props) {
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const ref = useRef<HTMLInputElement>(null);
  const open = () => {
    const el = ref.current;
    if (!el || disabled) return;
    try {
      el.showPicker?.();
    } catch {
      el.focus();
    }
  };
  return (
    <div className={cn("relative", className?.includes("w-") ? undefined : "w-full", className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={`${ariaLabel ?? "Date"}: ${isoToDmy(current) || "not set"}. Open calendar`}
        onClick={open}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}
        className={cn("input flex cursor-pointer items-center justify-between gap-2 tabular-nums", invalid && "border-danger-600", disabled && "cursor-not-allowed opacity-60")}
      >
        <span className={current ? undefined : "text-faint"}>{isoToDmy(current) || placeholder}</span>
        <CalendarDays className="size-4 shrink-0 text-muted" />
      </div>
      {/* Native picker, invisible, under the visible field so the calendar opens in place. */}
      <input
        ref={ref}
        id={id}
        type="date"
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        name={name}
        value={current}
        min={min}
        max={max}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          if (value === undefined) setInner(e.target.value);
          onChange?.({ target: { value: e.target.value } });
        }}
      />
    </div>
  );
}
