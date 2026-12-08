import type { ReactNode } from "react";
import { cn } from "./cn";
import { AutoInfo } from "./info-tip";

export function Card({ className, children, id, "data-tour": tour }: { className?: string; children: ReactNode; id?: string; "data-tour"?: string }) {
  return (
    <section id={id} className={cn("card", className)} data-tour={tour}>
      {children}
    </section>
  );
}

export function CardHeader({ title, description, actions, className, info }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; info?: string | false }) {
  return (
    <header className={cn("flex items-start justify-between gap-3 border-b border-line px-5 py-3.5", className)}>
      <div className="min-w-0">
        <div className="flex items-start"><h2 className="text-[0.9375rem] font-bold tracking-tight text-ink">{title}</h2><AutoInfo label={title} text={info} /></div>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("p-5", className)}>{children}</div>;
}

export function DescriptionList({ items, columns = 2 }: { items: { label: ReactNode; value: ReactNode }[]; columns?: 1 | 2 | 3 | 4 }) {
  const cols = { 1: "sm:grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" }[columns];
  return (
    <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-3", cols)}>
      {items.map((it, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-2xs font-bold uppercase tracking-[0.1em] text-muted">{it.label}</dt>
          <dd className="mt-0.5 text-sm text-ink break-words">{it.value ?? <span className="text-faint">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
