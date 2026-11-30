"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMoney } from "@pharmaxis/core";

const BAR = "#1B6650"; // brand-600
const GRID = "#EDE7DA";
const AXIS = "#66736C";

function compact(n: number) {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function TooltipBox({ active, payload, label, currency, valueLabel }: { active?: boolean; payload?: { value: number }[]; label?: string; currency: string; valueLabel: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-pop">
      <p className="font-medium text-ink">{label}</p>
      <p className="mt-0.5 flex items-center gap-1.5 text-ink-2">
        <span className="size-2 rounded-sm" style={{ background: BAR }} />
        {valueLabel}: <span className="font-semibold tabular text-ink">{formatMoney(payload[0]!.value, currency)}</span>
      </p>
    </div>
  );
}

/** Single-series vertical bars over time (one axis, one hue). */
export function TimeBarChart({ data, dataKey, currency, valueLabel, height = 220 }: { data: Record<string, unknown>[]; dataKey: string; currency: string; valueLabel: string; height?: number }) {
  const rows = data.map((d) => ({ ...d, label: new Date(`${d.day as string}T00:00:00Z`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }) }));
  return (
    <div style={{ height }} role="img" aria-label={`${valueLabel} by day`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barCategoryGap={rows.length > 20 ? 2 : "25%"}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS, fontSize: 11 }} interval="preserveStartEnd" minTickGap={16} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: AXIS, fontSize: 11 }} tickFormatter={compact} width={44} />
          <Tooltip cursor={{ fill: "rgb(201 168 92 / 0.12)" }} content={<TooltipBox currency={currency} valueLabel={valueLabel} />} />
          <Bar dataKey={dataKey} fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Ranked horizontal magnitude bars rendered as accessible HTML (label + value always visible). */
export function RankedBars({ rows, currency }: { rows: { label: string; value: number; sub?: string }[]; currency: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${formatMoney(r.value, currency)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="truncate font-medium text-ink">{r.label}</span>
            <span className="shrink-0 tabular text-ink-2">
              {formatMoney(r.value, currency)}
              {r.sub && <span className="ml-1.5 text-muted">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2 rounded bg-cloud">
            <div className="h-2 rounded" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: BAR }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
