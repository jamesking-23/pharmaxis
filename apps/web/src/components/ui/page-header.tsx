import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { AutoInfo } from "./info-tip";

/**
 * Page title block. Titles use the display serif (the website's voice); the first breadcrumb
 * doubles as the gold eyebrow so every page states where it sits.
 */
export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  meta,
  eyebrow,
  info,
}: {
  info?: string | false;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  meta?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="page-enter mb-6">
      {breadcrumbs && breadcrumbs.length > 0 ? (
        <nav aria-label="Breadcrumb" className="eyebrow mb-2 flex flex-wrap items-center gap-1.5">
          {breadcrumbs.map((b, i) => (
            <span key={i} className="flex items-center gap-1.5">
              {i > 0 && <ChevronRight className="size-3 text-gold-500" aria-hidden />}
              {b.href ? (
                <Link href={b.href} className="transition-colors hover:text-brand-700">
                  {b.label}
                </Link>
              ) : (
                <span className="text-muted">{b.label}</span>
              )}
            </span>
          ))}
        </nav>
      ) : eyebrow ? (
        <p className="eyebrow mb-2">{eyebrow}</p>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-start"><h1 data-page-title className="display text-[2rem] leading-[1.1] text-ink">{title}</h1><span className="mt-1 text-base"><AutoInfo label={title} text={info} /></span></div>
          {description && <p className="mt-1.5 max-w-3xl text-sm text-muted">{description}</p>}
          {meta && <div className="mt-2.5 flex flex-wrap items-center gap-2">{meta}</div>}
        </div>
        {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
