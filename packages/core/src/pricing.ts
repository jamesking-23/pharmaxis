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
