"use client";
import { useState, type InputHTMLAttributes } from "react";
import { cn } from "./cn";

export const PASSWORD_RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: "At least 10 characters", test: (v) => v.length >= 10 },
  { label: "A letter", test: (v) => /[A-Za-z]/.test(v) },
  { label: "A number", test: (v) => /[0-9]/.test(v) },
];

/**
 * Password input with a show/hide toggle and an optional live checklist of the
 * password rules (mirrors `passwordSchema` in @pharmaxis/core). The value is never
 * persisted anywhere; ActionForm clears it when a submission fails.
 */
export function PasswordInput({
  invalid,
  showRules,
  className,
  onChange,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; showRules?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  return (
    <div>
      <div className="relative">
        <input
          {...rest}
          type={visible ? "text" : "password"}
          className={cn("input pr-16", className)}
          aria-invalid={invalid || undefined}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => {
            setValue(e.target.value);
            onChange?.(e);
          }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-brand-700 hover:text-brand-800 focus-visible:outline-none focus-visible:underline"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {showRules && (
        <ul className="mt-2 grid gap-1 text-xs" aria-label="Password requirements">
          {PASSWORD_RULES.map((r) => {
            const met = r.test(value);
            return (
              <li key={r.label} className={cn("flex items-center gap-1.5", met ? "text-success-700" : "text-muted")}>
                <span aria-hidden="true" className={cn("inline-flex size-3.5 items-center justify-center rounded-full text-[9px] font-bold", met ? "bg-success-600 text-white" : "border border-line-strong")}>
                  {met ? "✓" : ""}
                </span>
                {r.label}
                <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
