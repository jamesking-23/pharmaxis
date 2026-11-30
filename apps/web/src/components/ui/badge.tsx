import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "brand" | "gold" | "success" | "warning" | "danger" | "info" | "forest";

const tones: Record<Tone, string> = {
  neutral: "bg-cloud text-ink-2 ring-line-strong",
  brand: "bg-brand-50 text-brand-700 ring-brand-200",
  gold: "bg-gold-50 text-gold-800 ring-gold-300",
  success: "bg-success-50 text-success-700 ring-success-600/20",
  warning: "bg-warning-50 text-warning-700 ring-warning-600/25",
  danger: "bg-danger-50 text-danger-700 ring-danger-600/20",
  info: "bg-info-50 text-info-600 ring-info-600/20",
  forest: "bg-forest-900 text-ivory ring-forest-900",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ring-inset whitespace-nowrap", tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, Tone> = {
  active: "success",
  available: "success",
  completed: "success",
  posted: "success",
  approved: "success",
  received: "success",
  paid: "success",
  verified: "brand",
  dispensed: "success",
  applied: "success",
  resolved: "success",
  compliant: "success",
  open: "info",
  draft: "neutral",
  counting: "info",
  in_transit: "info",
  pending: "warning",
  pending_approval: "warning",
  submitted: "warning",
  partially_received: "warning",
  partially_paid: "warning",
  partially_refunded: "warning",
  partially_dispensed: "warning",
  quarantined: "warning",
  minor_findings: "warning",
  awaiting_verification: "warning",
  refunded: "neutral",
  closed: "neutral",
  cancelled: "neutral",
  inactive: "neutral",
  dismissed: "neutral",
  disposed: "neutral",
  revoked: "danger",
  suspended: "danger",
  recalled: "danger",
  damaged: "danger",
  rejected: "danger",
  expired: "danger",
  failed: "danger",
  major_findings: "danger",
  offline: "warning",
  online: "neutral",
};

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return null;
  return (
    <Badge tone={STATUS_TONES[status] ?? "neutral"} dot>
      {label ?? humanize(status)}
    </Badge>
  );
}

export function humanize(s: string) {
  const t = s.replace(/[_.]/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}
