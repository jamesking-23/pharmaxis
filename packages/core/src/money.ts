/**
 * Money helpers. Amounts are handled as integer minor units (2 decimals) to avoid
 * floating-point drift; the database stores numeric(18,2) and is authoritative.
 */
export function toMinor(amount: number | string): number {
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) throw new Error(`Invalid amount: ${amount}`);
  return Math.round(n * 100);
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

/** Round half away from zero to 2 decimals (matches PostgreSQL round(numeric, 2)). */
export function round2(value: number): number {
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * 100 + Number.EPSILON * 100)) / 100;
}

const ZERO_DECIMAL = new Set(["UGX", "RWF", "BIF", "KMF", "DJF", "GNF", "JPY", "KRW", "XAF", "XOF"]);

export function currencyDecimals(currency: string): number {
  return ZERO_DECIMAL.has(currency.toUpperCase()) ? 0 : 2;
}

export function formatMoney(amount: number | string | null | undefined, currency = "UGX", opts: { withCode?: boolean } = {}): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const n = typeof amount === "string" ? Number(amount) : amount;
  const decimals = currencyDecimals(currency);
  const formatted = new Intl.NumberFormat("en-UG", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: Math.max(decimals, Number.isInteger(n) ? 0 : 2),
  }).format(n);
  return opts.withCode === false ? formatted : `${currency.toUpperCase()} ${formatted}`;
}

export function formatNumber(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined) return "—";
  return new Intl.NumberFormat("en-UG", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(n);
}

export function percent(part: number, whole: number, decimals = 1): string {
  if (!whole) return "—";
  return `${((part / whole) * 100).toFixed(decimals)}%`;
}
