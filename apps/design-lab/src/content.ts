// Single source of truth for marketing copy and contact details used by every concept.
// Copy is adapted only from the official PharmAxis product description; do not add claims here.

export const BRAND = {
  name: "PharmAxis",
  tagline: "The smarter way to manage your pharmacy.",
  closing: "One platform. Complete pharmacy control.",
  intro:
    "PharmAxis is a modern, all-in-one pharmacy management system designed to simplify operations, improve efficiency and give pharmacy owners complete control of their businesses.",
  scope:
    "From dispensing and point-of-sale transactions to inventory management, purchasing, financial tracking and business analytics, PharmAxis brings your pharmacy's essential operations together in one intelligent platform.",
  detail:
    "Manage products and stock batches, monitor expiry dates, track sales, process payments, manage suppliers, maintain customer and prescription records, and generate meaningful business reports — all from one centralised system.",
  branches:
    "Whether you operate a single pharmacy or manage multiple branches, PharmAxis gives you the tools to monitor performance, control inventory, manage staff and make informed business decisions.",
  value:
    "Designed with efficiency, reliability, security and business growth in mind — so pharmacy owners spend less time managing disconnected records and more time growing their businesses.",
};

export type FeatureKey = "pos" | "inventory" | "purchasing" | "dispensing" | "finance" | "reports" | "branches" | "staff" | "access";

export interface Feature {
  key: FeatureKey;
  title: string;
  short: string;
  body: string;
}

export const FEATURES: Feature[] = [
  { key: "pos", title: "Smart Point of Sale", short: "Fast sales, payments and receipts.", body: "Process sales efficiently, manage payments, issue receipts and maintain accurate transaction records." },
  { key: "inventory", title: "Advanced Inventory", short: "Batches, stock levels and expiry dates.", body: "Monitor stock levels, track batches, manage expiry dates and reduce losses from expired or poorly managed stock." },
  { key: "purchasing", title: "Purchasing & Suppliers", short: "Orders, goods received, balances.", body: "Manage purchase orders, goods received, supplier records and outstanding balances." },
  { key: "dispensing", title: "Prescriptions & Dispensing", short: "Organised records, controlled access.", body: "Organise prescription records and dispensing activities with appropriate access controls." },
  { key: "finance", title: "Financial Management", short: "Revenue, expenses and profitability.", body: "Monitor revenue, expenses, payments, costs and profitability." },
  { key: "reports", title: "Business Intelligence", short: "Reports that explain performance.", body: "Access meaningful reports and insights to understand your pharmacy's performance." },
  { key: "branches", title: "Multi-Branch Management", short: "Every location, one account.", body: "Manage multiple pharmacy locations from one account with organisation-specific controls and permissions." },
  { key: "staff", title: "Secure Access & Staff", short: "Roles for every employee.", body: "Control what different employees can access and do." },
  { key: "access", title: "Web & Android", short: "Use it in the browser or on Android.", body: "Use PharmAxis through its web platform or dedicated Android application." },
];

export const NAV = [
  { label: "Features", href: "#features" },
  { label: "Solutions", href: "#solutions" },
  { label: "Demo", href: "#demo" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
];

export const CTAS = {
  primary: "Get Started",
  signIn: "Sign In",
  explore: "Explore the Platform",
  demo: "View Demo",
  sales: "Contact Sales",
};

export const SOLUTIONS = [
  { title: "Independent pharmacies", body: "Run the counter, the stockroom and the books from one system instead of disconnected records." },
  { title: "Multi-branch groups", body: "See every branch from one account, with organisation-specific controls and permissions for each location." },
  { title: "Owners and managers", body: "Monitor performance, control inventory, manage staff and make informed business decisions." },
];

// Pricing is not published yet: plans are described without prices and route to sales.
export const PLANS = [
  { name: "Single pharmacy", for: "One location", points: ["Point of sale & receipts", "Batch & expiry tracking", "Suppliers & purchasing", "Reports"] },
  { name: "Multi-branch", for: "Two or more locations", points: ["Everything in Single pharmacy", "Branch-level controls", "Organisation-wide reporting", "Staff roles per branch"] },
  { name: "Enterprise", for: "Groups with special needs", points: ["Tailored onboarding", "Data migration support", "Dedicated contact", "Custom reporting"] },
];

export const FAQ = [
  { q: "Can I use PharmAxis for more than one branch?", a: "Yes. Manage multiple pharmacy locations from one account, with organisation-specific controls and permissions." },
  { q: "Does PharmAxis track expiry dates?", a: "Yes. Stock is tracked by batch, so you can monitor expiry dates and reduce losses from expired stock." },
  { q: "Which devices does it run on?", a: "Use PharmAxis through its web platform or the dedicated Android application." },
  { q: "Can I control what each employee can do?", a: "Yes. Secure access and staff management let you decide what different employees can access and do." },
  { q: "How do I get a price for my pharmacy?", a: "Contact sales on WhatsApp and we will recommend the right plan for your pharmacy." },
];

// ---- Sign In destination ----------------------------------------------------------------
// The PharmAxis app's public address (production). Change it when a custom domain is connected.
// If emptied, Sign In falls back to the contact section.
export const APP_URL = "https://pharmaxis-one.vercel.app";
export const SIGN_IN_HREF = APP_URL ? `${APP_URL}/login` : "#signin";

// ---- Developer contacts (edit here only) -------------------------------------------------
export const WHATSAPP_MESSAGE = "Hello, I would like to know more about PharmAxis and its pharmacy management features.";
export const CONTACTS = [
  { id: "wa1", label: "WhatsApp Contact 1", display: "+256 784 119 867", number: "256784119867" },
  { id: "wa2", label: "WhatsApp Contact 2", display: "+256 700 203 841", number: "256700203841" },
];
export const waLink = (number: string, message = WHATSAPP_MESSAGE) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

// Illustrative sample data for product demos (clearly fictional pharmacy data).
export const DEMO_PRODUCTS = [
  { sku: "PCM500", name: "Paracetamol 500mg", unit: "tablet", price: 200, stock: 1240, batch: "B-2411", expiry: "2027-08" },
  { sku: "AMX250", name: "Amoxicillin 250mg", unit: "capsule", price: 500, stock: 86, batch: "A-0925", expiry: "2026-12" },
  { sku: "ORS01", name: "Oral rehydration salts", unit: "sachet", price: 1000, stock: 312, batch: "O-1103", expiry: "2027-03" },
  { sku: "IBU400", name: "Ibuprofen 400mg", unit: "tablet", price: 300, stock: 640, batch: "I-0712", expiry: "2027-01" },
  { sku: "VITC", name: "Vitamin C 500mg", unit: "tablet", price: 250, stock: 42, batch: "V-0503", expiry: "2026-11" },
  { sku: "ALU20", name: "Artemether/Lumefantrine", unit: "pack", price: 8000, stock: 120, batch: "L-0218", expiry: "2027-05" },
];
