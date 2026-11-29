import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "./cn";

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
  const body = (
    <div className={cn("card group relative h-full p-4 transition-colors", href && "hover:border-teal-600/40")}>
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
          {icon}
          {label}
        </p>
        {href && <ArrowUpRight className="size-3.5 text-faint transition-colors group-hover:text-teal-600" aria-hidden />}
      </div>
      <p className={cn("mt-2 text-[1.375rem] font-semibold leading-7 tracking-tight tabular", accent)}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
  return href ? (
    <Link href={href} className="block h-full">
      {body}
    </Link>
  ) : (
    body
  );
}
