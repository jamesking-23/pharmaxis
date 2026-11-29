import { businessDate, formatMoney, formatNumber } from "@pharmaxis/core";

export { formatMoney, formatNumber };

export function fmtDate(value: string | Date | null | undefined, timeZone = "Africa/Kampala"): string {
  if (!value) return "—";
  // Plain dates (YYYY-MM-DD) are calendar dates: never shift them by timezone.
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!)).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  }
  return new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone });
}

export function fmtDateTime(value: string | Date | null | undefined, timeZone = "Africa/Kampala"): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone });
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
