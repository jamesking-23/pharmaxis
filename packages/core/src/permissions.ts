/**
 * Permission catalogue. MUST mirror supabase/migrations/*_onboarding_staff_compliance.sql.
 * A DB test asserts both lists are identical. UI uses this only to hide or show
 * controls — every permission is enforced on the server.
 */
export const PERMISSIONS = {
  "dashboard.view": { module: "dashboard", label: "View dashboards" },
  "sales.view": { module: "sales", label: "View sales and receipts" },
  "sales.create": { module: "sales", label: "Create sales at the point of sale" },
  "sales.discount": { module: "sales", label: "Apply discounts within the configured limit" },
  "sales.override_price": { module: "sales", label: "Override list prices" },
  "sales.refund": { module: "sales", label: "Issue refunds" },
  "sales.reverse": { module: "sales", label: "Reverse (void) sales" },
  "sales.credit": { module: "sales", label: "Sell on credit and record customer payments" },
  "cash.manage_session": { module: "sales", label: "Open and close own cash sessions" },
  "cash.view_all_sessions": { module: "sales", label: "View and close any cash session" },
  "inventory.view": { module: "inventory", label: "View stock levels, batches and movements" },
  "inventory.view_costs": { module: "inventory", label: "View purchase costs, valuation and margins" },
  "inventory.receive": { module: "inventory", label: "Receive goods and post opening stock" },
  "inventory.adjust": { module: "inventory", label: "Request stock adjustments" },
  "inventory.approve_adjustment": { module: "inventory", label: "Approve stock adjustments" },
  "inventory.transfer": { module: "inventory", label: "Create and dispatch stock transfers" },
  "inventory.stocktake": { module: "inventory", label: "Perform stocktakes" },
  "inventory.approve_stocktake": { module: "inventory", label: "Approve stocktake variances" },
  "inventory.manage_batches": { module: "inventory", label: "Quarantine, recall and release batches" },
  "inventory.dispose": { module: "inventory", label: "Dispose of stock" },
  "products.manage": { module: "catalogue", label: "Create and edit products and prices" },
  "purchasing.view": { module: "purchasing", label: "View purchasing records and suppliers" },
  "purchasing.create_po": { module: "purchasing", label: "Create purchase orders" },
  "purchasing.approve_po": { module: "purchasing", label: "Approve purchase orders" },
  "purchasing.pay_suppliers": { module: "purchasing", label: "Record supplier payments" },
  "suppliers.manage": { module: "purchasing", label: "Create and edit suppliers" },
  "customers.view": { module: "customers", label: "View customers" },
  "customers.manage": { module: "customers", label: "Create and edit customers" },
  "patients.view": { module: "customers", label: "View prescriptions and patient clinical details" },
  "prescriptions.manage": { module: "customers", label: "Record and close prescriptions" },
  "prescriptions.verify": { module: "customers", label: "Verify prescriptions" },
  "dispensing.dispense": { module: "customers", label: "Dispense against prescriptions" },
  "finance.view": { module: "finance", label: "View financial records" },
  "finance.manage_expenses": { module: "finance", label: "Record and void expenses" },
  "finance.manage_accounts": { module: "finance", label: "Manage the chart of accounts" },
  "finance.export": { module: "finance", label: "Export financial reports" },
  "reports.view": { module: "reports", label: "View operational reports" },
  "reports.export": { module: "reports", label: "Export reports" },
  "compliance.view": { module: "compliance", label: "View compliance registers" },
  "compliance.manage": { module: "compliance", label: "Manage inspection and regulatory records" },
  "staff.view": { module: "staff", label: "View staff and their roles" },
  "staff.manage": { module: "staff", label: "Invite, suspend and assign roles to staff" },
  "roles.manage": { module: "staff", label: "Create and edit custom roles" },
  "branches.manage": { module: "branches", label: "Create and edit branches" },
  "settings.manage": { module: "settings", label: "Manage organisation settings and payment methods" },
  "devices.manage": { module: "settings", label: "Register and revoke devices" },
  "audit.view": { module: "compliance", label: "View the audit trail" },
  "sync.resolve_conflicts": { module: "inventory", label: "Review and resolve offline sync conflicts" },
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const PERMISSION_CODES = Object.keys(PERMISSIONS) as Permission[];

export interface PermissionGrant {
  permission_code: string;
  branch_id: string | null;
}

/** Client-side mirror of app.has_permission: org-wide grant or a grant for the branch. */
export function hasPermission(grants: readonly PermissionGrant[], permission: Permission, branchId?: string | null): boolean {
  return grants.some(
    (g) => g.permission_code === permission && (g.branch_id === null || (branchId != null && g.branch_id === branchId)),
  );
}

/** Permission held anywhere (any branch or organisation-wide). */
export function hasPermissionAnywhere(grants: readonly PermissionGrant[], permission: Permission): boolean {
  return grants.some((g) => g.permission_code === permission);
}
