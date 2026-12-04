import { businessDate, formatMoney, formatNumber } from "@pharmaxis/core";

export { formatMoney, formatNumber };

/** Dates are shown DD/MM/YYYY everywhere. */
export function fmtDate(value: string | Date | null | undefined, timeZone = "Africa/Kampala"): string {
  if (!value) return "—";
  // Plain dates (YYYY-MM-DD) are calendar dates: never shift them by timezone.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  }
  return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone });
}

export function fmtDateTime(value: string | Date | null | undefined, timeZone = "Africa/Kampala"): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
}

export function fmtTime(value: string | Date | null | undefined, timeZone = "Africa/Kampala"): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
}

export function today(timeZone = "Africa/Kampala"): string {
  return businessDate(new Date(), timeZone);
}

export function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Validated date range from search params, defaulting to the last N days. */
export function dateRange(sp: { from?: string; to?: string }, timeZone: string, defaultDays = 30): { from: string; to: string } {
  const t = today(timeZone);
  const valid = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
  const to = valid(sp.to) ?? t;
  const from = valid(sp.from) ?? shiftDate(to, -(defaultDays - 1));
  return from <= to ? { from, to } : { from: to, to: from };
}

export function money(ctxCurrency: string) {
  return (n: number | string | null | undefined) => formatMoney(n, ctxCurrency);
}

/** ISO timestamp for the start of a business day in a timezone, e.g. 2026-11-29T00:00:00+03:00. */
export function dayStart(isoDate: string, timeZone = "Africa/Kampala"): string {
  const probe = new Date(`${isoDate}T12:00:00Z`);
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = name.match(/GMT([+-]\d{2}):?(\d{2})?/);
  const offset = m ? `${m[1]}:${m[2] ?? "00"}` : "+00:00";
  return `${isoDate}T00:00:00${offset}`;
}

/** [start, end) timestamps covering a business date range in a timezone. */
export function dayRange(from: string, to: string, timeZone = "Africa/Kampala"): [string, string] {
  return [dayStart(from, timeZone), dayStart(shiftDate(to, 1), timeZone)];
}
