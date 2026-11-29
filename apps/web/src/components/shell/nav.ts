import type { Permission } from "@pharmaxis/core";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Visible when the user holds any of these permissions anywhere. */
  any: Permission[];
  children?: { href: string; label: string; any?: Permission[] }[];
}

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "LayoutDashboard", any: ["dashboard.view"] },
  {
    href: "/pos",
    label: "Point of Sale",
    icon: "ScanBarcode",
    any: ["sales.create", "sales.view"],
    children: [
      { href: "/pos", label: "Sell", any: ["sales.create"] },
      { href: "/sales", label: "Sales history", any: ["sales.view"] },
      { href: "/cash-sessions", label: "Cash sessions", any: ["cash.manage_session", "cash.view_all_sessions"] },
    ],
  },
  {
    href: "/inventory",
    label: "Inventory",
    icon: "Boxes",
    any: ["inventory.view"],
    children: [
      { href: "/inventory", label: "Stock overview" },
      { href: "/inventory/products", label: "Products" },
      { href: "/inventory/expiry", label: "Expiry" },
      { href: "/inventory/movements", label: "Movements" },
      { href: "/inventory/adjustments", label: "Adjustments" },
      { href: "/inventory/transfers", label: "Transfers" },
      { href: "/inventory/stocktakes", label: "Stocktakes" },
      { href: "/inventory/conflicts", label: "Sync conflicts", any: ["sync.resolve_conflicts"] },
    ],
  },
  {
    href: "/purchasing",
    label: "Purchasing",
    icon: "Truck",
    any: ["purchasing.view", "inventory.receive"],
    children: [
      { href: "/purchasing/orders", label: "Purchase orders", any: ["purchasing.view"] },
      { href: "/purchasing/receipts", label: "Goods received", any: ["purchasing.view", "inventory.receive"] },
      { href: "/purchasing/suppliers", label: "Suppliers", any: ["purchasing.view"] },
      { href: "/purchasing/payables", label: "Payables", any: ["purchasing.view", "finance.view"] },
    ],
  },
  {
    href: "/customers",
    label: "Customers & Rx",
    icon: "Users",
    any: ["customers.view", "patients.view"],
    children: [
      { href: "/customers", label: "Customers", any: ["customers.view"] },
      { href: "/prescriptions", label: "Prescriptions", any: ["patients.view"] },
    ],
  },
  {
    href: "/finance",
    label: "Finance",
    icon: "Landmark",
    any: ["finance.view"],
    children: [
      { href: "/finance", label: "Overview" },
      { href: "/finance/expenses", label: "Expenses" },
      { href: "/finance/journal", label: "Journal" },
      { href: "/finance/receivables", label: "Receivables" },
      { href: "/finance/accounts", label: "Chart of accounts" },
    ],
  },
  { href: "/reports", label: "Reports & Analytics", icon: "BarChart3", any: ["reports.view", "finance.view", "inventory.view_costs"] },
  {
    href: "/compliance",
    label: "Compliance & Records",
    icon: "ShieldCheck",
    any: ["compliance.view", "audit.view"],
    children: [
      { href: "/compliance", label: "Registers", any: ["compliance.view"] },
      { href: "/compliance/inspections", label: "Inspections", any: ["compliance.view"] },
      { href: "/compliance/requirements", label: "Requirements", any: ["compliance.view"] },
      { href: "/compliance/audit", label: "Audit trail", any: ["audit.view"] },
    ],
  },
  { href: "/branches", label: "Branches", icon: "Building2", any: ["branches.manage", "dashboard.view"] },
  { href: "/staff", label: "Staff & Permissions", icon: "UserCog", any: ["staff.view"] },
  { href: "/settings", label: "Settings", icon: "Settings", any: ["settings.manage", "devices.manage"] },
];
