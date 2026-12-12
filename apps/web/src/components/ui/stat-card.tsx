import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "./cn";
import { AutoInfo } from "./info-tip";

/** Key figure. A thin gold rule marks it; state tones colour the figure, never the whole card. */
export function StatCard({
  label,
  value,
  sub,
  href,
  tone = "default",
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href?: string;
  tone?: "default" | "warning" | "danger" | "success";
  icon?: ReactNode;
}) {
  const accent = { default: "text-ink", warning: "text-warning-700", danger: "text-danger-700", success: "text-success-700" }[tone];
  const rule = { default: "bg-gold-500", warning: "bg-warning-600", danger: "bg-danger-600", success: "bg-success-600" }[tone];
  const body = (
    <div className={cn("card group relative h-full overflow-hidden p-4 pl-5 transition-[border-color,box-shadow,transform] duration-200", !href && "stat-card", href && "hover:-translate-y-0.5 hover:border-brand-600/30 hover:shadow-pop")}>
      <span className={cn("absolute inset-y-4 left-0 w-[3px] rounded-r", rule)} aria-hidden />
      {/* Festive ornaments: empty unless the festive theme is on (components/festive/styles.tsx). */}
      <span className="festive-snow" aria-hidden />
      <span className="festive-orn" aria-hidden />
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-2xs font-bold uppercase tracking-[0.1em] text-muted">
          {icon}
          {label}
          <AutoInfo label={label} />
        </p>
        {href && <ArrowUpRight className="size-3.5 text-faint transition-[color,transform] group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-gold-600" aria-hidden />}
      </div>
      <p className={cn("mt-2 text-[1.5rem] font-bold leading-8 tracking-tight tabular", accent)}>{value}</p>
      {sub && <p className="stat-sub mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="stat-card block h-full rounded-lg">
      {body}
    </Link>
  ) : (
    body
  );
}
