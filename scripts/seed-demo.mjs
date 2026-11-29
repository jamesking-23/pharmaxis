// Development-only demo data. Creates "DEMO" users and an organisation through the
// same RPCs the application uses. Refuses to run against non-local Supabase.
//   node scripts/seed-demo.mjs
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:54321";
const SECRET = process.env.SUPABASE_SECRET_KEY ?? "sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz";
const PUBLISHABLE = process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
if (!/127\.0\.0\.1|localhost/.test(URL)) throw new Error("seed-demo only runs against a local Supabase instance");

const PASSWORD = "DemoPass2026!";
const admin = createClient(URL, SECRET, { auth: { persistSession: false } });

async function user(email, fullName) {
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existing = list.users.find((u) => u.email === email);
  if (existing) return existing.id;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) throw error;
  return data.user.id;
}

async function as(email) {
  const c = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}

function iso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const must = (r, label) => {
  if (r.error) throw new Error(`${label}: ${r.error.message}`);
  return r.data;
};

const ownerEmail = "owner@demo.pharmaxis.local";
await user(ownerEmail, "Demo Owner");
const cashierId = await user("cashier@demo.pharmaxis.local", "Demo Cashier");
const pharmacistId = await user("pharmacist@demo.pharmaxis.local", "Demo Pharmacist");
const owner = await as(ownerEmail);

const { data: existingOrg } = await owner.from("organisations").select("id").ilike("name", "DEMO%").maybeSingle();
if (existingOrg) {
  console.log("Demo organisation already exists:", existingOrg.id);
  process.exit(0);
}

const orgId = must(await owner.rpc("create_organisation", { p_name: "DEMO — Kampala Demo Pharmacy", p_branch_name: "Kampala Road (Demo)", p_branch_code: "KLA", p_phone: "+256 700 000000", p_address: "Plot 1, Kampala Road (demo address)" }), "create org");
const { data: branch } = await owner.from("branches").select("id").eq("org_id", orgId).single();
await owner.rpc("complete_onboarding", { p_org: orgId });
const { data: roles } = await owner.from("roles").select("id, template_code").eq("org_id", orgId);
const role = Object.fromEntries(roles.map((r) => [r.template_code, r.id]));
await admin.from("memberships").insert([{ org_id: orgId, user_id: cashierId }, { org_id: orgId, user_id: pharmacistId }]);
await admin.from("user_roles").insert([
  { org_id: orgId, user_id: cashierId, role_id: role.cashier, branch_id: branch.id },
  { org_id: orgId, user_id: pharmacistId, role_id: role.pharmacist, branch_id: branch.id },
]);

const cats = must(await owner.from("product_categories").insert(["Analgesics", "Antibiotics", "Antimalarials", "Vitamins & Supplements", "Personal care", "Medical devices"].map((name) => ({ org_id: orgId, name }))).select("id, name"), "categories");
const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));
const products = [
  ["DEMO-PCM500", "Paracetamol 500mg tablets", "Paracetamol", "Analgesics", "500mg", "Tablet", "tablet", 200, 90, "none", "6009880000011"],
  ["DEMO-IBU400", "Ibuprofen 400mg tablets", "Ibuprofen", "Analgesics", "400mg", "Tablet", "tablet", 300, 140, "pharmacy_only", "6009880000028"],
  ["DEMO-AMX500", "Amoxicillin 500mg capsules", "Amoxicillin", "Antibiotics", "500mg", "Capsule", "capsule", 500, 210, "prescription_only", "6009880000035"],
  ["DEMO-ALU", "Artemether/Lumefantrine 20/120mg", "Artemether + Lumefantrine", "Antimalarials", "20/120mg", "Tablet", "pack", 8000, 4200, "pharmacy_only", "6009880000042"],
  ["DEMO-VITC", "Vitamin C 1000mg effervescent", "Ascorbic acid", "Vitamins & Supplements", "1000mg", "Tablet", "tube", 12000, 7000, "none", "6009880000059"],
  ["DEMO-ORS", "Oral rehydration salts sachet", "ORS", "Analgesics", null, "Powder", "sachet", 1000, 450, "none", "6009880000066"],
  ["DEMO-SOAP", "Antiseptic soap 100g", null, "Personal care", null, null, "bar", 3500, 2100, "none", "6009880000073"],
  ["DEMO-BPM", "Digital blood pressure monitor", null, "Medical devices", null, "Device", "unit", 150000, 98000, "none", "6009880000080"],
];
const inserted = must(await owner.from("products").insert(products.map(([sku, name, generic, c, strength, form, unit, price, cost, rx]) => ({
  org_id: orgId, sku, name, generic_name: generic, category_id: cat[c], strength, dosage_form: form, base_unit: unit, selling_price: price, default_purchase_price: cost,
  prescription_class: rx, kind: c === "Medical devices" ? "medical_device" : c === "Personal care" ? "cosmetic" : "medicine", requires_expiry: c !== "Medical devices", reorder_level: unit === "tablet" || unit === "capsule" ? 200 : 5,
}))).select("id, sku"), "products");
const pid = Object.fromEntries(inserted.map((p) => [p.sku, p.id]));
must(await owner.from("product_barcodes").insert(products.map((p) => ({ org_id: orgId, product_id: pid[p[0]], barcode: p[10] }))), "barcodes");
must(await owner.from("product_units").insert([{ org_id: orgId, product_id: pid["DEMO-PCM500"], name: "Strip", factor: 10, selling_price: 1800 }, { org_id: orgId, product_id: pid["DEMO-AMX500"], name: "Strip", factor: 10, selling_price: 4800 }]), "units");

must(await owner.rpc("post_opening_stock", { p_branch: branch.id, p_lines: [
  { product_id: pid["DEMO-PCM500"], batch_number: "PCM-A1", expiry_date: iso(25), qty: 120, unit_cost: 85 },
  { product_id: pid["DEMO-PCM500"], batch_number: "PCM-B2", expiry_date: iso(400), qty: 1000, unit_cost: 90 },
  { product_id: pid["DEMO-IBU400"], batch_number: "IBU-77", expiry_date: iso(300), qty: 150, unit_cost: 140 },
  { product_id: pid["DEMO-AMX500"], batch_number: "AMX-12", expiry_date: iso(500), qty: 400, unit_cost: 210 },
  { product_id: pid["DEMO-ALU"], batch_number: "ALU-5", expiry_date: iso(70), qty: 40, unit_cost: 4200 },
  { product_id: pid["DEMO-VITC"], batch_number: "VC-9", expiry_date: iso(200), qty: 3, unit_cost: 7000 },
  { product_id: pid["DEMO-ORS"], batch_number: "ORS-1", expiry_date: iso(600), qty: 200, unit_cost: 450 },
  { product_id: pid["DEMO-SOAP"], batch_number: "SOAP-1", expiry_date: iso(900), qty: 60, unit_cost: 2100 },
  { product_id: pid["DEMO-BPM"], batch_number: "BPM-S1", expiry_date: null, qty: 4, unit_cost: 98000 },
] }), "opening stock");

const supplier = must(await owner.from("suppliers").insert({ org_id: orgId, name: "DEMO Medical Distributors Ltd", contact_person: "Demo Contact", phone: "+256 700 111111", payment_terms_days: 30 }).select("id").single(), "supplier");
const po = must(await owner.rpc("save_purchase_order", { p_id: null, p_branch: branch.id, p_supplier: supplier.id, p_expected_date: iso(3), p_notes: "Demo order", p_lines: [
  { product_id: pid["DEMO-IBU400"], qty_ordered: 500, unit_cost_estimate: 135 }, { product_id: pid["DEMO-VITC"], qty_ordered: 24, unit_cost_estimate: 6800 },
] }), "po");
await owner.rpc("submit_purchase_order", { p_id: po });
await owner.rpc("decide_purchase_order", { p_id: po, p_approve: true, p_notes: "Demo approval" });

const session = must(await owner.rpc("open_cash_session", { p_branch: branch.id, p_opening_float: 50000 }), "session");
const { data: pms } = await owner.from("payment_methods").select("id, code").eq("org_id", orgId);
const pm = Object.fromEntries(pms.map((p) => [p.code, p.id]));
const sales = [
  [["DEMO-PCM500", 20], ["DEMO-ORS", 2]], [["DEMO-IBU400", 10]], [["DEMO-SOAP", 1], ["DEMO-PCM500", 10]], [["DEMO-ALU", 1]], [["DEMO-VITC", 1], ["DEMO-ORS", 3]],
];
for (const [i, lines] of sales.entries()) {
  const items = lines.map(([sku, q]) => ({ product_id: pid[sku], quantity: q, unit_price: products.find((p) => p[0] === sku)[7] }));
  const total = items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
  must(await owner.rpc("complete_sale", { p: { client_txn_id: crypto.randomUUID(), branch_id: branch.id, cash_session_id: session, items, payments: [i % 2 ? { payment_method_id: pm.mtn_momo, amount: total, reference: `DEMO-MM-${1000 + i}` } : { payment_method_id: pm.cash, amount: total, tendered: Math.ceil(total / 5000) * 5000 }] } }), `sale ${i}`);
}
await owner.from("customers").insert([{ org_id: orgId, full_name: "Demo Patient One", phone: "+256 700 222222" }, { org_id: orgId, full_name: "Demo Patient Two", phone: "+256 700 333333" }]);

console.log("Demo data ready.");
console.log(`  Owner:      ${ownerEmail} / ${PASSWORD}`);
console.log(`  Cashier:    cashier@demo.pharmaxis.local / ${PASSWORD}`);
console.log(`  Pharmacist: pharmacist@demo.pharmaxis.local / ${PASSWORD}`);
