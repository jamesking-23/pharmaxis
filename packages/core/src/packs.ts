/**
 * Pack units. Stock is always counted in the product's base unit (tablet, capsule, ml, sachet…).
 * Larger packs are product_units with a factor = base units per pack, e.g. Strip = 10, Box = 100.
 */
export interface PackUnit { name: string; factor: number }

export const BASE_UNITS = ["tablet", "capsule", "sachet", "ml", "bottle", "tube", "vial", "ampoule", "piece", "pack", "unit"] as const;

const plural = (n: number, word: string) => (n === 1 || /s$/.test(word) ? word : /(x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`);

/** 346 tablets with Strip=10, Box=100 → "3 Boxes · 4 Strips · 6 tablets". */
export function packBreakdown(qty: number, units: PackUnit[], baseUnit: string): string {
  const q = Math.max(0, Math.floor(qty));
  if (q === 0) return `0 ${plural(0, baseUnit)}`;
  const sorted = [...units].filter((u) => u.factor > 1).sort((a, b) => b.factor - a.factor);
  let rest = q;
  const parts: string[] = [];
  for (const u of sorted) {
    const n = Math.floor(rest / u.factor);
    if (n > 0) { parts.push(`${n} ${plural(n, u.name)}`); rest -= n * u.factor; }
  }
  if (rest > 0 || parts.length === 0) parts.push(`${rest} ${plural(rest, baseUnit)}`);
  return parts.join(" · ");
}

/** Convert a quantity entered in a pack unit to base units (3 Boxes of 100 → 300). */
export const toBaseQty = (qty: number, factor: number) => Math.round(qty * Math.max(1, factor));

/**
 * Build the pack ladder from "N base units per strip" and "M strips per box".
 * Either level may be omitted (e.g. a bottle sold whole has no packs).
 */
export function buildPackLadder(opts: { perStrip?: number | null; stripsPerBox?: number | null; perBox?: number | null }): PackUnit[] {
  const units: PackUnit[] = [];
  const strip = opts.perStrip && opts.perStrip > 1 ? Math.floor(opts.perStrip) : null;
  if (strip) units.push({ name: "Strip", factor: strip });
  const box = strip && opts.stripsPerBox && opts.stripsPerBox > 0 ? strip * Math.floor(opts.stripsPerBox) : opts.perBox && opts.perBox > 1 ? Math.floor(opts.perBox) : null;
  if (box && box > (strip ?? 1)) units.push({ name: "Box", factor: box });
  return units;
}

/**
 * "How is it sold?" choices when adding a product (web and Android use the same list).
 * `unit` becomes the base unit stock is counted in; `packs` says whether strips/boxes apply.
 */
export const SELL_FORMS = [
  { unit: "tablet", label: "Tablets", dosageForm: "Tablet", packs: true, expiry: true },
  { unit: "capsule", label: "Capsules", dosageForm: "Capsule", packs: true, expiry: true },
  { unit: "sachet", label: "Sachets", dosageForm: "Sachet", packs: true, expiry: true },
  { unit: "bottle", label: "Bottle", dosageForm: "Bottle", packs: false, expiry: true },
  { unit: "tube", label: "Tube", dosageForm: "Tube", packs: false, expiry: true },
  { unit: "vial", label: "Vial / ampoule", dosageForm: "Vial / ampoule", packs: true, expiry: true },
  { unit: "piece", label: "Piece / device", dosageForm: "Device", packs: false, expiry: false },
] as const;
export type SellForm = (typeof SELL_FORMS)[number];
