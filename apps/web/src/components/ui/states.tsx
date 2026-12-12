import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Lock } from "lucide-react";
import Link from "next/link";
import { festivePick, holidayEmptyNote, parseDbError, PERMISSIONS, type Permission } from "@pharmaxis/core";
import { cn } from "./cn";

export function EmptyState({ title, description, action, icon, className, heading: H = "h3" }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode; className?: string; heading?: "h1" | "h3" }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {/* Festive picture replaces the icon while the festive theme is on (components/festive/styles.tsx). */}
      <span className="festive-empty" data-orn={festivePick([0, 1, 2, 3], title)} aria-hidden />
      <div className="empty-icon relative mb-4 flex size-12 items-center justify-center rounded-full bg-gold-50 text-gold-700 ring-1 ring-gold-300/70 ring-offset-4 ring-offset-white">
        {icon ?? <Inbox className="size-5" aria-hidden />}
      </div>
      <H className="display text-xl text-ink">{title}</H>
      {description && <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>}
      <p className="holiday-only holiday-christmas mt-2 text-xs font-medium text-gold-700">{holidayEmptyNote("christmas")}</p>
      <p className="holiday-only holiday-prenewyear mt-2 text-xs font-medium text-gold-700">{holidayEmptyNote("prenewyear")}</p>
      <p className="holiday-only holiday-newyear mt-2 text-xs font-medium text-gold-700">{holidayEmptyNote("newyear")}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, action }: { title?: string; message?: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger-600/25 bg-danger-50 p-4">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger-600" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-danger-700">{title}</p>
        {message && <p className="mt-0.5 text-sm text-danger-700/90">{parseDbError(message).message}</p>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

export function Notice({ tone = "info", title, children, icon }: { tone?: "info" | "warning" | "danger" | "success"; title?: string; children?: ReactNode; icon?: ReactNode }) {
  const styles = {
    info: "border-info-600/20 bg-info-50 text-info-600",
    warning: "border-warning-600/30 bg-warning-50 text-warning-700",
    danger: "border-danger-600/25 bg-danger-50 text-danger-700",
    success: "border-success-600/25 bg-success-50 text-success-700",
  }[tone];
  return (
    <div className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm", styles)}>
      {icon ?? <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>}
      </div>
    </div>
  );
}

export function AccessDenied({ permission }: { permission?: string }) {
  return (
    <EmptyState
      heading="h1"
      icon={<Lock className="size-5" aria-hidden />}
      title="You don't have access to this area"
      description={permission ? `Your role does not allow: ${PERMISSIONS[permission as Permission]?.label.toLowerCase() ?? permission}. Ask the owner or an administrator if you need it.` : "Ask the owner or an administrator if you need access."}
      action={<Link href="/dashboard" className="text-sm font-semibold text-brand-700 underline">Back to the dashboard</Link>}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-7 w-56" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  );
}
