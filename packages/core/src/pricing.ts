import { currencyDecimals } from "./money";

/** Rounds a price the way the database does for this currency (whole units for UGX etc., else cents). */
export function roundPrice(value: number, currency: string): number {
  const f = 10 ** currencyDecimals(currency);
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(value) * f + Number.EPSILON * f)) / f;
}

/** Selling price that gives `pct` % profit on top of the purchase price: cost × (1 + pct/100). */
export function priceFromMarkup(cost: number, pct: number, currency: string): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(pct) || cost <= 0 || pct < 0) return null;
  return roundPrice(cost * (1 + pct / 100), currency);
}

/** Profit % that a selling price gives on a purchase price (null when there is no cost). */
export function markupFromPrice(cost: number, price: number): number | null {
  if (!Number.isFinite(cost) || !Number.isFinite(price) || cost <= 0) return null;
  return Math.round(((price - cost) / cost) * 10000) / 100;
}

/** Valid range for a bulk price change: more than -100 % (a price cannot reach zero) and at most +1000 %. */
export function isValidPriceChange(pct: number): boolean {
  return Number.isFinite(pct) && pct !== 0 && pct > -100 && pct <= 1000;
}

/** New price after raising (pct > 0) or lowering (pct < 0) by a percentage — matches bulk_adjust_prices. */
export function adjustPrice(price: number, pct: number, currency: string): number {
  return roundPrice(price * (1 + pct / 100), currency);
}

/**
 * Reads an amount typed as a plain number ("1,833.33") or as a box price over units per box ("22000/12"),
 * so the per-unit price is worked out for the user. Also accepts "×"/"*" (e.g. "1500*2"). Result has 2 decimals.
 * Returns null for empty or unreadable input, division by zero, or a negative result.
 */
export function parseAmountExpression(input: string): number | null {
  const text = input.replace(/,/g, "").replace(/×|x/gi, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!text) return null;
  const m = /^(\d+(?:\.\d+)?|\.\d+)(?:([/*])(\d+(?:\.\d+)?|\.\d+))?$/.exec(text);
  if (!m) return null;
  const a = Number(m[1]);
  if (!m[2]) return a;
  const b = Number(m[3]);
  if (m[2] === "/" && b === 0) return null;
  const v = m[2] === "/" ? a / b : a * b;
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
}

/** True when the text is a calculation ("22000/12") rather than a plain number. */
export function isAmountExpression(input: string): boolean {
  return /[/*×÷x]/i.test(input) && parseAmountExpression(input) != null;
}
