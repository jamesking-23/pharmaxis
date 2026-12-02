// Demonstration data for the Android design laboratory. Every figure here is illustrative sample
// data shaped like the real PharmAxis model (products, batches, sales, purchase orders); the
// production Android app reads these from the PharmAxis backend.

export const CURRENCY = "UGX";
export const ugx = (n: number) => `${CURRENCY} ${Math.round(n).toLocaleString("en-US")}`;
export const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`);

const DAY = 86400000;
const today = new Date();
today.setHours(0, 0, 0, 0);
const inDays = (d: number) => new Date(today.getTime() + d * DAY);
export const fmtDate = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
export const daysUntil = (d: Date) => Math.round((d.getTime() - today.getTime()) / DAY);

export interface Batch { id: string; number: string; expiry: Date; qty: number; cost: number; status: "available" | "quarantined" }
export interface Product {
  id: string; sku: string; barcode: string; name: string; generic: string; strength: string; form: string;
  category: string; unit: string; price: number; reorder: number; rx: boolean; batches: Batch[];
}

const P = (id: string, sku: string, name: string, generic: string, strength: string, form: string, category: string, unit: string, price: number, reorder: number, rx: boolean, batches: [string, number, number, number, Batch["status"]?][]): Product => ({
  id, sku, barcode: `600988001${id.padStart(4, "0")}`, name, generic, strength, form, category, unit, price, reorder, rx,
  batches: batches.map(([n, exp, qty, cost, status], i) => ({ id: `${id}-${i}`, number: n, expiry: inDays(exp), qty, cost, status: status ?? "available" })),
});

export const PRODUCTS: Product[] = [
  P("1", "PCM500", "Paracetamol 500mg", "Paracetamol", "500mg", "Tablet", "Analgesics", "tablet", 200, 200, false, [["PCM-A1", 24, 90, 75], ["PCM-B4", 410, 1000, 70]]),
  P("2", "AMX500", "Amoxicillin 500mg", "Amoxicillin", "500mg", "Capsule", "Antibiotics", "capsule", 500, 200, true, [["AMX-11", 610, 400, 210]]),
  P("3", "ALU20", "Artemether/Lumefantrine", "Artemether + Lumefantrine", "20/120mg", "Tablet", "Antimalarials", "pack", 8000, 20, false, [["ALU-5", 69, 39, 4200]]),
  P("4", "IBU400", "Ibuprofen 400mg", "Ibuprofen", "400mg", "Tablet", "Analgesics", "tablet", 300, 200, false, [["IBU-77", 300, 140, 140]]),
  P("5", "ORS", "Oral rehydration salts", "ORS", "20.5g", "Sachet", "Rehydration", "sachet", 1000, 50, false, [["ORS-1", 600, 195, 450]]),
  P("6", "VITC", "Vitamin C 1000mg", "Ascorbic acid", "1000mg", "Effervescent", "Vitamins", "tube", 12000, 5, false, [["VC-9", 199, 2, 7000]]),
  P("7", "MTF500", "Metformin 500mg", "Metformin", "500mg", "Tablet", "Diabetes", "tablet", 250, 300, true, [["MTF-3", 140, 120, 110], ["MTF-4", -6, 30, 105, "quarantined"]]),
  P("8", "CPM4", "Chlorphenamine 4mg", "Chlorphenamine", "4mg", "Tablet", "Antihistamines", "tablet", 100, 100, false, [["CPM-8", 45, 300, 40]]),
  P("9", "AML5", "Amlodipine 5mg", "Amlodipine", "5mg", "Tablet", "Cardiovascular", "tablet", 400, 100, true, [["AML-2", 520, 0, 150]]),
  P("10", "ZNC20", "Zinc 20mg", "Zinc sulfate", "20mg", "Dispersible", "Rehydration", "tablet", 150, 100, false, [["ZNC-6", 15, 60, 60]]),
  P("11", "BPM", "Blood pressure monitor", "Device", "Digital", "Device", "Devices", "unit", 150000, 2, false, [["BPM-S1", 2000, 4, 98000]]),
  P("12", "SOAP", "Antiseptic soap 100g", "Chloroxylenol", "100g", "Bar", "Personal care", "bar", 3500, 10, false, [["SOAP-1", 900, 59, 2100]]),
];

export const stockOf = (p: Product) => p.batches.filter((b) => b.status === "available" && daysUntil(b.expiry) >= 0).reduce((s, b) => s + b.qty, 0);
export const nextExpiry = (p: Product) => p.batches.filter((b) => b.qty > 0).map((b) => b.expiry).sort((a, b) => a.getTime() - b.getTime())[0];
export const stockState = (p: Product): "out" | "low" | "ok" => (stockOf(p) === 0 ? "out" : stockOf(p) <= p.reorder ? "low" : "ok");
export const CATEGORIES = Array.from(new Set(PRODUCTS.map((p) => p.category)));

export const SALES_7D = [412000, 538000, 476000, 621000, 590000, 702000, 648500];
export const SALES_HOURS = [12, 38, 64, 92, 71, 58, 84, 110, 96, 73, 41, 22].map((v) => v * 1000);
export const DAYS_7 = Array.from({ length: 7 }, (_, i) => inDays(i - 6).toLocaleDateString("en-GB", { weekday: "short" }));
export const CATEGORY_MIX = [
  { label: "Antimalarials", value: 31 }, { label: "Analgesics", value: 22 }, { label: "Antibiotics", value: 18 },
  { label: "Vitamins", value: 12 }, { label: "Other", value: 17 },
];

export interface Sale { id: string; number: string; time: string; items: number; total: number; method: "Cash" | "MTN MoMo" | "Airtel Money"; status: "completed" | "pending_sync" }
export const SALES: Sale[] = [
  { id: "s5", number: "KLA-000148", time: "14:32", items: 3, total: 15200, method: "MTN MoMo", status: "completed" },
  { id: "s4", number: "KLA-000147", time: "14:05", items: 1, total: 8000, method: "Cash", status: "completed" },
  { id: "s3", number: "KLA-000146", time: "13:41", items: 5, total: 23900, method: "Airtel Money", status: "pending_sync" },
  { id: "s2", number: "KLA-000145", time: "12:58", items: 2, total: 1300, method: "Cash", status: "completed" },
  { id: "s1", number: "KLA-000144", time: "12:11", items: 4, total: 31500, method: "Cash", status: "completed" },
];

export interface Supplier { id: string; name: string; contact: string; phone: string; terms: number; balance: number }
export const SUPPLIERS: Supplier[] = [
  { id: "sup1", name: "Medisource Distributors", contact: "Grace N.", phone: "+256 700 000 101", terms: 30, balance: 1840000 },
  { id: "sup2", name: "Nile Pharma Supplies", contact: "Peter O.", phone: "+256 700 000 202", terms: 14, balance: 0 },
  { id: "sup3", name: "Lakeside Medical Ltd", contact: "Aisha K.", phone: "+256 700 000 303", terms: 45, balance: 615000 },
];

export type POStatus = "draft" | "pending_approval" | "approved" | "partially_received" | "received";
export interface PO { id: string; number: string; supplier: string; date: Date; expected: Date; status: POStatus; lines: { productId: string; qty: number; received: number; cost: number }[] }
export const POS_INITIAL: PO[] = [
  { id: "po3", number: "PO-KLA-000031", supplier: "sup1", date: inDays(-1), expected: inDays(3), status: "pending_approval", lines: [{ productId: "2", qty: 500, received: 0, cost: 205 }, { productId: "7", qty: 600, received: 0, cost: 108 }] },
  { id: "po2", number: "PO-KLA-000030", supplier: "sup3", date: inDays(-4), expected: inDays(0), status: "approved", lines: [{ productId: "1", qty: 1000, received: 0, cost: 70 }, { productId: "10", qty: 300, received: 0, cost: 58 }] },
  { id: "po1", number: "PO-KLA-000029", supplier: "sup2", date: inDays(-12), expected: inDays(-8), status: "received", lines: [{ productId: "5", qty: 200, received: 200, cost: 450 }] },
];

export const MOVEMENTS = (p: Product) => [
  { id: "m1", when: "Today 14:32", kind: "Sale", qty: -2, batch: p.batches[0]?.number ?? "-", by: "Grace (cashier)" },
  { id: "m2", when: "Today 11:05", kind: "Sale", qty: -5, batch: p.batches[0]?.number ?? "-", by: "Grace (cashier)" },
  { id: "m3", when: "Yesterday", kind: "Goods received", qty: 200, batch: p.batches[p.batches.length - 1]?.number ?? "-", by: "Owner" },
  { id: "m4", when: "3 days ago", kind: "Adjustment", qty: -1, batch: p.batches[0]?.number ?? "-", by: "Manager (approved)" },
];

export type AlertKind = "expired" | "expiring" | "low" | "approval" | "sync" | "rx";
export interface Alert { id: string; kind: AlertKind; title: string; body: string; time: string; productId?: string }
export const ALERTS_INITIAL: Alert[] = [
  { id: "a1", kind: "expired", title: "Expired stock on hand", body: "Metformin 500mg · batch MTF-4 expired 6 days ago (30 tablets, quarantined).", time: "08:00", productId: "7" },
  { id: "a2", kind: "expiring", title: "Expiring in 15 days", body: "Zinc 20mg · batch ZNC-6 · 60 tablets. Sell first.", time: "08:00", productId: "10" },
  { id: "a3", kind: "expiring", title: "Expiring in 24 days", body: "Paracetamol 500mg · batch PCM-A1 · 90 tablets.", time: "08:00", productId: "1" },
  { id: "a4", kind: "low", title: "Out of stock", body: "Amlodipine 5mg has no sellable stock. Reorder level 100.", time: "09:12", productId: "9" },
  { id: "a5", kind: "low", title: "Low stock", body: "Vitamin C 1000mg · 2 tubes left (reorder at 5).", time: "10:40", productId: "6" },
  { id: "a6", kind: "approval", title: "Purchase order awaiting approval", body: "PO-KLA-000031 · Medisource Distributors · UGX 167,300.", time: "11:02" },
  { id: "a7", kind: "rx", title: "Prescription to verify", body: "RX-000212 · 2 items · received at the counter.", time: "12:30" },
  { id: "a8", kind: "sync", title: "1 sale waiting to sync", body: "KLA-000146 was recorded offline and will sync automatically.", time: "13:41" },
];

export const BRANCHES = [{ id: "b1", name: "Kampala Road", code: "KLA" }, { id: "b2", name: "Ntinda", code: "NTD" }];
export const USER = { name: "Grace Namutebi", role: "Branch manager", email: "grace@example.pharmacy" };
export const PAY_METHODS = ["Cash", "MTN MoMo", "Airtel Money"] as const;
