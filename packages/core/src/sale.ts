import { round2, toMinor, fromMinor } from "./money";

/**
 * Cart arithmetic. This mirrors public.complete_sale exactly so the POS can show
 * correct totals offline. The server recomputes everything and is authoritative.
 */
export interface CartLineInput {
  quantity: number; // in sale units
  unitPrice: number; // per sale unit
  discountAmount?: number; // absolute, per line
  taxRatePct?: number | null;
  taxInclusive?: boolean | null;
}

export interface CartLineTotals {
  gross: number;
  discount: number;
  net: number;
  tax: number;
  lineTotal: number;
}

export function computeLine(line: CartLineInput): CartLineTotals {
  if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw new Error("Quantity must be a positive whole number");
  if (line.unitPrice < 0) throw new Error("Price cannot be negative");
  const gross = round2(line.unitPrice * line.quantity);
  const discount = round2(line.discountAmount ?? 0);
  if (discount < 0 || discount > gross) throw new Error("Discount must be between zero and the line amount");
  const net = round2(gross - discount);
  const rate = line.taxRatePct ?? 0;
  const inclusive = line.taxInclusive ?? true;
  let tax = 0;
  if (rate > 0) tax = inclusive ? round2((net * rate) / (100 + rate)) : round2((net * rate) / 100);
  const lineTotal = round2(net + (inclusive ? 0 : tax));
  return { gross, discount, net, tax, lineTotal };
}

export interface CartTotals {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  lines: CartLineTotals[];
}

export function computeCart(lines: CartLineInput[]): CartTotals {
  const computed = lines.map(computeLine);
  const sum = (f: (l: CartLineTotals) => number) => fromMinor(computed.reduce((acc, l) => acc + toMinor(f(l)), 0));
  return {
    subtotal: sum((l) => l.gross),
    discountTotal: sum((l) => l.discount),
    taxTotal: sum((l) => l.tax),
    total: sum((l) => l.lineTotal),
    lines: computed,
  };
}

export interface PaymentInput {
  kind: "cash" | "mobile_money" | "bank_transfer" | "card" | "credit" | "other";
  amount: number;
  tendered?: number;
  reference?: string;
  requiresReference?: boolean;
}

export interface PaymentValidation {
  ok: boolean;
  paid: number;
  remaining: number;
  change: number;
  errors: string[];
}

/** Payments must sum exactly to the total; cash may be over-tendered to give change. */
export function validatePayments(total: number, payments: PaymentInput[]): PaymentValidation {
  const errors: string[] = [];
  let paidMinor = 0;
  let changeMinor = 0;
  for (const p of payments) {
    if (!(p.amount > 0)) errors.push("Each payment amount must be greater than zero");
    paidMinor += toMinor(p.amount);
    if (p.kind === "cash") {
      const tendered = p.tendered ?? p.amount;
      if (tendered < p.amount) errors.push("Cash tendered is less than the amount");
      changeMinor += toMinor(tendered) - toMinor(p.amount);
    }
    if (p.requiresReference && !p.reference?.trim()) errors.push("A transaction reference is required for this payment method");
  }
  const remainingMinor = toMinor(total) - paidMinor;
  if (remainingMinor > 0) errors.push("Payments do not cover the total");
  if (remainingMinor < 0) errors.push("Payments exceed the total");
  return {
    ok: errors.length === 0,
    paid: fromMinor(paidMinor),
    remaining: fromMinor(remainingMinor),
    change: fromMinor(changeMinor),
    errors,
  };
}

/** Discount as percentage of the gross line (for limit checks). */
export function discountPct(gross: number, discount: number): number {
  return gross > 0 ? (discount / gross) * 100 : 0;
}
