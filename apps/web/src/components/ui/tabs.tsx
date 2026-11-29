import Link from "next/link";
import { cn } from "./cn";

/** URL-driven tabs (server-rendered; each tab is a link so state survives refresh). */
export function LinkTabs({ tabs, active }: { tabs: { key: string; label: string; href: string; count?: number | null }[]; active: string }) {
  return (
    <nav className="no-print mb-4 flex gap-1 overflow-x-auto border-b border-line" aria-label="Tabs">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={cn(
            "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            t.key === active ? "border-teal-600 text-teal-700" : "border-transparent text-muted hover:text-ink",
          )}
        >
          {t.label}
          {t.count != null && (
            <span className={cn("rounded px-1.5 text-2xs", t.key === active ? "bg-teal-50 text-teal-700" : "bg-cloud text-muted")}>{t.count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
