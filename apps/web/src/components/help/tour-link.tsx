import Link from "next/link";
import type { ReactNode } from "react";
import { helpTour } from "@pharmaxis/core/help-center";

/** Opens the tour's page with the tour running. */
export function TourLink({ tour, className, children }: { tour: string; className?: string; children: ReactNode }) {
  const t = helpTour(tour);
  if (!t) return null;
  return <Link href={`${t.route}?tour=${t.id}`} className={className} prefetch={false}>{children}</Link>;
}
