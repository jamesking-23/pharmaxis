import type { HelpModule, HelpPlatform } from "./types";

/**
 * Help modules follow the app's real navigation. Each module's articles are the manual chapters listed in
 * `chapters`, so content and the User Manual cannot drift apart.
 */
export const HELP_MODULES: HelpModule[] = [
  { id: "getting-started", title: "Getting started", group: "basics", icon: "compass", chapters: ["1", "2", "3", "22"],
    description: "Sign in, find your way around, switch pharmacy or branch, and learn the key terms.",
    webRoutes: ["/onboarding"], androidRoutes: ["/login"] },
  { id: "dashboard", title: "Dashboard", group: "operations", icon: "dashboard", chapters: ["4"],
    description: "Today's sales, stock warnings and notifications at a glance.",
    webRoutes: ["/dashboard"], androidRoutes: ["/"] },
  { id: "pos", title: "Point of Sale & sales", group: "operations", icon: "pos", chapters: ["9"],
    description: "Selling, taking payment, cash sessions, held sales, receipts, refunds and reversals.",
    webRoutes: ["/pos", "/sales", "/cash-sessions"], androidRoutes: ["/pos", "/sale", "/sales", "/cash"] },
  { id: "products", title: "Products & catalogue", group: "operations", icon: "products", chapters: ["5"],
    description: "Adding products, pack sizes and prices, categories, importing a stock list and changing prices in bulk.",
    webRoutes: ["/inventory/products", "/inventory/import"], androidRoutes: ["/product", "/import", "/price-variations", "/scan"] },
  { id: "inventory", title: "Inventory & stock", group: "operations", icon: "inventory", chapters: ["6"],
    description: "Stock levels, expiry, batches, adjustments, stocktakes, transfers between branches and sync conflicts.",
    webRoutes: ["/inventory"], androidRoutes: ["/inventory", "/alerts", "/stocktakes", "/approvals"] },
  { id: "purchasing", title: "Purchasing & suppliers", group: "operations", icon: "purchasing", chapters: ["7"],
    description: "Suppliers, purchase orders and approval, receiving goods, payables and supplier payments.",
    webRoutes: ["/purchasing"], androidRoutes: ["/orders", "/purchase", "/suppliers", "/supplier"] },
  { id: "customers", title: "Customers & prescriptions", group: "operations", icon: "customers", chapters: ["8"],
    description: "Customer records and credit, recording and verifying prescriptions, dispensing at the till.",
    webRoutes: ["/customers", "/prescriptions"], androidRoutes: ["/customers", "/customer", "/prescriptions", "/prescription"] },
  { id: "finance", title: "Finance", group: "management", icon: "finance", chapters: ["10"],
    description: "Expenses, the journal, receivables, chart of accounts and trial balance.",
    webRoutes: ["/finance"], androidRoutes: ["/finance", "/receivables"] },
  { id: "reports", title: "Reports & analytics", group: "management", icon: "reports", chapters: ["11"],
    description: "The business report, the report catalogue, exports and the end-of-day email.",
    webRoutes: ["/reports"], androidRoutes: ["/reports", "/report-tables"] },
  { id: "compliance", title: "Compliance & records", group: "management", icon: "compliance", chapters: ["12"],
    description: "Dispensing and controlled-drug registers, inspections, requirements and the audit trail.",
    webRoutes: ["/compliance"], androidRoutes: ["/compliance"] },
  { id: "staff", title: "Staff, roles & branches", group: "management", icon: "staff", chapters: ["15", "16"],
    description: "Adding staff and PIN logins, roles and permissions, co-owners and branches.",
    webRoutes: ["/staff", "/branches"], androidRoutes: ["/staff", "/branches"] },
  { id: "settings", title: "Settings & administration", group: "management", icon: "settings", chapters: ["17"],
    description: "Business details, policies, payment methods, taxes, opening hours, daily report, devices and data export.",
    webRoutes: ["/settings"], androidRoutes: ["/settings", "/devices"] },
  { id: "workflows", title: "Step-by-step workflows", group: "basics", icon: "workflows", chapters: ["14"],
    description: "Complete tasks from start to finish: setting up, buying, receiving, selling, prescriptions and month-end.",
    webRoutes: [], androidRoutes: [] },
  { id: "android", title: "Android app", group: "platform", icon: "android", chapters: ["13"],
    description: "Installing and updating the app, signing in, selling and what the app can do.",
    webRoutes: [], androidRoutes: ["/more"] },
  { id: "offline", title: "Working offline", group: "platform", icon: "offline", chapters: ["18"],
    description: "What works without internet, preparing a terminal, synchronising and conflicts.",
    webRoutes: [], androidRoutes: [] },
  { id: "security", title: "Security & your account", group: "platform", icon: "security", chapters: ["19"],
    description: "How your data is protected, your password and PIN, and good practice.",
    webRoutes: ["/account"], androidRoutes: [] },
  { id: "support", title: "Troubleshooting & getting help", group: "platform", icon: "support", chapters: ["20", "21", "23"],
    description: "Common problems and fixes, frequently asked questions, known limitations and how to reach support.",
    webRoutes: ["/help"], androidRoutes: ["/help"] },
];

const BY_ID = new Map(HELP_MODULES.map((m) => [m.id, m]));
export const helpModule = (id: string | null | undefined): HelpModule | undefined => (id ? BY_ID.get(id) : undefined);

/** The help module for the page the user is on (longest matching route prefix), or undefined. */
export function helpModuleForRoute(path: string | null | undefined, platform: HelpPlatform = "web"): HelpModule | undefined {
  if (!path) return undefined;
  const clean = path.split(/[?#]/)[0]!.replace(/\/\(tabs\)/, "").replace(/\/+$/, "") || "/";
  let best: { m: HelpModule; len: number } | undefined;
  for (const m of HELP_MODULES) {
    for (const r of platform === "web" ? m.webRoutes : m.androidRoutes) {
      const hit = r === "/" ? clean === "/" || clean === "/index" : clean === r || clean.startsWith(r + "/");
      if (hit && (!best || r.length > best.len)) best = { m, len: r.length };
    }
  }
  return best?.m;
}
