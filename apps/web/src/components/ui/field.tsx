import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
import { AutoInfo } from "./info-tip";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
  info,
}: {
  info?: string | false;
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)} data-field={typeof label === "string" ? label : undefined}>
      {label && (
        <div className="flex items-start">
          <label htmlFor={htmlFor} className="label">
            {label}
            {required && <span className="text-danger-600"> *</span>}
          </label>
          <AutoInfo label={label} text={info} />
        </div>
      )}
      {children}
      {error ? (
        <p className="mt-1 text-xs text-danger-700" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn("input", className)} aria-invalid={invalid || undefined} {...rest} />;
}

export function Select({ className, invalid, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select className={cn("input", className)} aria-invalid={invalid || undefined} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, invalid, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={cn("input", className)} aria-invalid={invalid || undefined} {...rest} />;
}

export function Checkbox({ label, hint, info, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; hint?: ReactNode; info?: string | false }) {
  return (
    <div className="flex items-start">
      <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer">
        <input type="checkbox" className="mt-0.5 size-4 rounded border-line-strong accent-brand-700" {...rest} />
        <span>
          {label}
          {hint && <span className="block text-xs text-muted">{hint}</span>}
        </span>
      </label>
      <AutoInfo label={label} text={info} />
    </div>
  );
}
