"use client";
import { DateInput } from "@/components/ui/date-input";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { cn } from "./cn";
import { AutoInfo } from "./info-tip";

/** Updates URL search params (server pages re-render with the new filters). */
export function useParamUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (updates: Record<string, string | null | undefined>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === undefined || v === "") sp.delete(k);
      else sp.set(k, v);
    }
    if (!("page" in updates)) sp.delete("page");
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`);
  };
}

export function SearchFilter({ placeholder = "Search…", param = "q", className }: { placeholder?: string; param?: string; className?: string }) {
  const params = useSearchParams();
  const update = useParamUpdater();
  const [value, setValue] = useState(params.get(param) ?? "");
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get(param) ?? "") !== value) update({ [param]: value || null });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input className="input pl-8" placeholder={placeholder} value={value} onChange={(e) => setValue(e.target.value)} aria-label={placeholder} />
      <span className="absolute -right-4 top-0"><AutoInfo label="Filter: Search" /></span>
    </div>
  );
}

export function SelectFilter({ param, options, label, allLabel = "All" }: { param: string; options: { value: string; label: string }[]; label: string; allLabel?: string }) {
  const params = useSearchParams();
  const update = useParamUpdater();
  return (
    <span className="inline-flex items-start">
    <select className="input w-auto min-w-36" aria-label={label} value={params.get(param) ?? ""} onChange={(e) => update({ [param]: e.target.value || null })}>
      <option value="">{allLabel}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
    <AutoInfo label={`Filter: ${label}`} />
    </span>
  );
}

export function DateRangeFilter({ from, to }: { from: string; to: string }) {
  const update = useParamUpdater();
  const preset = (days: number | "month" | "year") => {
    const end = new Date();
    const start = new Date();
    if (days === "month") start.setDate(1);
    else if (days === "year") {
      start.setMonth(0, 1);
    } else start.setDate(end.getDate() - days + 1);
    const iso = (d: Date) => d.toLocaleDateString("en-CA");
    update({ from: iso(start), to: iso(end) });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-0.5 rounded-md border border-line-strong bg-white p-0.5">
        {[
          ["Today", 1],
          ["7d", 7],
          ["30d", 30],
          ["MTD", "month"],
          ["YTD", "year"],
        ].map(([label, d]) => (
          <button key={label as string} type="button" onClick={() => preset(d as number)} className="rounded px-2 py-1 text-xs font-semibold text-ink-2 transition-colors hover:bg-brand-50 hover:text-brand-700">
            {label}
          </button>
        ))}
      </div>
      <DateInput className="w-40" value={from} max={to} onChange={(e) => update({ from: e.target.value })} aria-label="From date" />
      <span className="text-muted">–</span>
      <DateInput className="w-40" value={to} min={from} onChange={(e) => update({ to: e.target.value })} aria-label="To date" />
      <AutoInfo label="Filter: Period" />
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="no-print flex flex-wrap items-center gap-2 border-b border-line bg-paper/60 px-4 py-3">{children}</div>;
}
