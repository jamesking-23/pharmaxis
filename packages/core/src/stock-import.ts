/**
 * "Stock list" import: one row per medicine, in the words a pharmacy uses. Headers are matched
 * loosely (case, spaces and common synonyms), so a sheet saved from Excel or Google Sheets works.
 */
import { parseCsvObjects } from "./csv";
import { buildPackLadder, toBaseQty, type PackUnit } from "./packs";

export const STOCK_TEMPLATE_HEADERS = [
  "Product name", "Generic name", "Strength", "Sold as", "Per strip", "Strips per box", "Price per unit", "Price per strip", "Price per box",
  "Barcode", "Category", "Prescription", "Reorder level", "Quantity", "Quantity in", "Batch", "Expiry", "Cost per quantity unit",
] as const;

export const STOCK_TEMPLATE_CSV = [
  STOCK_TEMPLATE_HEADERS.join(","),
  "Panadol 500mg,Paracetamol,500mg,tablet,10,10,200,1900,18000,6001234567890,Pain relief,No,100,5,box,PN2401,2027-06-30,15000",
  "Amoxil 250mg,Amoxicillin,250mg,capsule,10,10,500,4800,45000,,Antibiotics,Yes,50,30,strip,AMX778,2026-11-30,3500",
  "ORS sachet,Oral rehydration salts,,sachet,,,1000,,,,,No,20,48,sachet,ORS55,2028-01-31,600",
  "Cough syrup 100ml,Dextromethorphan,100ml,bottle,,,6500,,,,Cough & cold,No,6,12,bottle,CS901,2027-03-31,4200",
].join("\n");

const SYN: Record<string, string[]> = {
  name: ["productname", "product", "name", "item", "itemname", "brand", "medicine", "drug"],
  generic: ["genericname", "generic", "inn", "activeingredient"],
  strength: ["strength", "dose"],
  unit: ["soldas", "unit", "baseunit", "form", "dosageform", "smallestunit"],
  perStrip: ["perstrip", "tabletsperstrip", "unitsperstrip", "capsulesperstrip", "stripsize"],
  stripsPerBox: ["stripsperbox", "stripsinbox"],
  perBox: ["perbox", "unitsperbox", "tabletsperbox", "packsize", "boxsize"],
  price: ["priceperunit", "unitprice", "price", "sellingprice", "retailprice", "pricepertablet"],
  stripPrice: ["priceperstrip", "stripprice"],
  boxPrice: ["priceperbox", "boxprice"],
  barcode: ["barcode", "ean", "upc", "code"],
  category: ["category", "group", "class"],
  rx: ["prescription", "rx", "prescriptiononly", "pom"],
  reorder: ["reorderlevel", "reorder", "minimumstock", "minstock", "alertat"],
  qty: ["quantity", "qty", "stock", "onhand", "quantityonhand", "stockonhand"],
  qtyIn: ["quantityin", "qtyin", "quantityunit", "countedin"],
  batch: ["batch", "batchnumber", "batchno", "lot", "lotnumber"],
  expiry: ["expiry", "expirydate", "exp", "expires", "bestbefore"],
  cost: ["costperquantityunit", "cost", "unitcost", "costprice", "buyingprice", "purchaseprice"],
};
const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");

export interface StockRow {
  line: number;
  name: string; generic_name?: string; strength?: string; base_unit: string;
  units: (PackUnit & { selling_price?: number })[];
  selling_price: number; barcode?: string; category?: string;
  prescription_class: "none" | "pharmacy_only" | "prescription_only";
  reorder_level: number;
  stock?: { qty_base: number; batch_number: string; expiry_date: string | null; unit_cost_base: number; entered: string };
}

const num = (v: string | undefined) => {
  if (v == null || v.trim() === "") return undefined;
  const n = Number(v.replace(/[, ]/g, "").replace(/^ugx/i, ""));
  return Number.isFinite(n) ? n : NaN;
};

/** Accepts YYYY-MM-DD, DD/MM/YYYY, MM/YYYY and YYYY-MM (end of month). */
export function parseExpiry(v: string | undefined): string | null | "invalid" {
  if (!v || !v.trim()) return null;
  const s = v.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2]!.padStart(2, "0")}-${m[3]!.padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[/.-](\d{4})$/) ?? s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) {
    const [y, mo] = m[1]!.length === 4 ? [Number(m[1]), Number(m[2])] : [Number(m[2]), Number(m[1])];
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${y}-${String(mo).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  }
  return "invalid";
}

export function parseStockList(csv: string): { rows: StockRow[]; errors: string[]; unknownColumns: string[] } {
  const raw = parseCsvObjects(csv);
  const errors: string[] = [];
  if (raw.length === 0) return { rows: [], errors: ["The file has no rows under the header."], unknownColumns: [] };
  const headers = Object.keys(raw[0]!);
  const map: Partial<Record<keyof typeof SYN, string>> = {};
  const unknown: string[] = [];
  for (const h of headers) {
    const key = (Object.keys(SYN) as (keyof typeof SYN)[]).find((k) => SYN[k]!.includes(norm(h)) && !map[k]);
    if (key) map[key] = h; else if (h.trim()) unknown.push(h);
  }
  if (!map.name) return { rows: [], errors: ['A "Product name" column is required. Download the template to see the expected columns.'], unknownColumns: unknown };
  if (!map.price) return { rows: [], errors: ['A "Price per unit" column (selling price of the smallest unit) is required.'], unknownColumns: unknown };
  const get = (r: Record<string, string>, k: keyof typeof SYN) => (map[k] ? r[map[k]!]?.trim() : undefined) || undefined;
  const rows: StockRow[] = [];
  raw.forEach((r, i) => {
    const line = i + 2;
    const name = get(r, "name");
    if (!name) { if (Object.values(r).some((v) => v.trim())) errors.push(`Row ${line}: product name is empty.`); return; }
    const price = num(get(r, "price"));
    if (price == null || Number.isNaN(price) || price < 0) { errors.push(`Row ${line} (${name}): price per unit must be a number.`); return; }
    const base = (get(r, "unit") ?? "unit").toLowerCase().replace(/s$/, "");
    const ladder = buildPackLadder({ perStrip: num(get(r, "perStrip")), stripsPerBox: num(get(r, "stripsPerBox")), perBox: num(get(r, "perBox")) });
    const sp = num(get(r, "stripPrice")); const bp = num(get(r, "boxPrice"));
    const units = ladder.map((u) => ({ ...u, selling_price: u.name === "Strip" ? sp : bp }));
    const rxRaw = (get(r, "rx") ?? "no").toLowerCase();
    const prescription_class = /^(y|yes|true|rx|pom|prescription)/.test(rxRaw) ? "prescription_only" : /pharm/.test(rxRaw) ? "pharmacy_only" : "none";
    const row: StockRow = {
      line, name, generic_name: get(r, "generic"), strength: get(r, "strength"), base_unit: base, units, selling_price: price,
      barcode: get(r, "barcode"), category: get(r, "category"), prescription_class, reorder_level: Math.max(0, Math.floor(num(get(r, "reorder")) ?? 0)),
    };
    const qty = num(get(r, "qty"));
    if (qty != null) {
      if (Number.isNaN(qty) || qty < 0) { errors.push(`Row ${line} (${name}): quantity must be a number.`); return; }
      if (qty > 0) {
        const qin = (get(r, "qtyIn") ?? base).toLowerCase();
        const unit = /box|carton|pack/.test(qin) ? ladder.find((u) => u.name === "Box") : /strip|blister|card/.test(qin) ? ladder.find((u) => u.name === "Strip") : undefined;
        if (/box|strip|blister|carton|card/.test(qin) && !unit) { errors.push(`Row ${line} (${name}): quantity is in "${qin}" but the pack size (Per strip / Strips per box) is missing.`); return; }
        const factor = unit?.factor ?? 1;
        const batch = get(r, "batch");
        const exp = parseExpiry(get(r, "expiry"));
        if (!batch) { errors.push(`Row ${line} (${name}): batch number is required for stock.`); return; }
        if (exp === "invalid") { errors.push(`Row ${line} (${name}): expiry must be a date like 2027-06-30 or 30/06/2027.`); return; }
        const cost = num(get(r, "cost")) ?? 0;
        if (Number.isNaN(cost)) { errors.push(`Row ${line} (${name}): cost must be a number.`); return; }
        row.stock = { qty_base: toBaseQty(qty, factor), batch_number: batch, expiry_date: exp, unit_cost_base: Math.round((cost / factor) * 100) / 100, entered: `${qty} ${unit?.name ?? base}` };
      }
    }
    rows.push(row);
  });
  return { rows, errors, unknownColumns: unknown };
}
