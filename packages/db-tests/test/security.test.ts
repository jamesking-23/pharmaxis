import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  addStock,
  admin,
  createUser,
  expectError,
  isoDate,
  pool,
  rpc,
  saleInput,
  select,
  setupPharmacy,
  userEmail,
  type Pharmacy,
} from "./helpers";

let a: Pharmacy;
let b: Pharmacy;
let branch2: string;

beforeAll(async () => {
  a = await setupPharmacy("Alpha Pharmacy");
  b = await setupPharmacy("Beta Pharmacy");
  await addStock(a.owner, a.branchId, [{ product_id: a.paracetamol, batch_number: "A1", expiry_date: isoDate(300), qty: 100, unit_cost: 100 }]);
  await addStock(b.owner, b.branchId, [{ product_id: b.paracetamol, batch_number: "B1", expiry_date: isoDate(300), qty: 100, unit_cost: 100 }]);
  await rpc(a.owner, "complete_sale", saleInput(a, [{ product_id: a.paracetamol, quantity: 1 }], [{ payment_method_id: a.cash, amount: 200 }]));
  const [br] = await select<{ id: string }>(a.owner, "insert into public.branches (org_id, code, name) values ($1, 'SEC2', 'Second') returning id", [a.orgId]);
  branch2 = br!.id;
  await addStock(a.owner, branch2, [{ product_id: a.paracetamol, batch_number: "A2", expiry_date: isoDate(300), qty: 50, unit_cost: 100 }]);
});

afterAll(async () => {
  await pool.end();
});

describe("Tenant isolation (scenario 11)", () => {
  it("one organisation cannot read another's records", async () => {
    for (const table of ["organisations", "branches", "products", "batches", "sales", "payments", "customers", "journal_entries", "audit_events", "accounts"]) {
      const col = table === "organisations" ? "id" : "org_id";
      const rows = await select(b.owner, `select id from public.${table} where ${col} = $1`, [a.orgId]);
      expect(rows, table).toHaveLength(0);
    }
    const stock = await select(b.owner, "select * from public.v_stock_levels where org_id = $1", [a.orgId]);
    expect(stock).toHaveLength(0);
    const costs = await select(b.owner, "select * from public.v_batch_costs where org_id = $1", [a.orgId]);
    expect(costs).toHaveLength(0);
  });

  it("one organisation cannot write into another's", async () => {
    await expectError(
      rpc(b.owner, "complete_sale", saleInput(a, [{ product_id: a.paracetamol, quantity: 1 }], [{ payment_method_id: a.cash, amount: 200 }])),
      /permission_denied/,
    );
    await expectError(select(b.owner, "insert into public.products (org_id, sku, name) values ($1, 'X', 'Intruder')", [a.orgId]), /row-level security/);
    await expectError(rpc(b.owner, "post_opening_stock", a.branchId, []), /permission_denied/);
    await expectError(rpc(b.owner, "dashboard_summary", a.orgId, null, isoDate(-1), isoDate(0)), /permission_denied/);
    // Mixing another tenant's payment method into one's own sale is rejected.
    await rpc(b.owner, "open_cash_session", b.branchId, 0).catch(() => undefined);
    await expectError(
      rpc(b.owner, "complete_sale", saleInput(b, [{ product_id: b.paracetamol, quantity: 1 }], [{ payment_method_id: a.cash, amount: 200 }])),
      /invalid_payment_method/,
    );
    await expectError(
      rpc(b.owner, "complete_sale", saleInput(b, [{ product_id: a.paracetamol, quantity: 1 }], [{ payment_method_id: b.cash, amount: 200 }])),
      /invalid_product/,
    );
  });

  it("anonymous users see nothing and can call nothing", async () => {
    // anon has no table privileges at all on cost-protected tables, and RLS hides the rest.
    await expectError(select(null, "select id from public.products"), /permission denied/);
    expect(await select(null, "select id from public.sales")).toHaveLength(0);
    await expectError(select(null, "select public.dashboard_summary($1, null, current_date, current_date)", [a.orgId]), /permission denied/);
  });
});

describe("Branch isolation (scenario 12)", () => {
  it("a branch-scoped manager cannot access another branch", async () => {
    const mgr = await addMember(a, "branch_manager", a.branchId);
    const visible = await select<{ branch_id: string }>(mgr, "select distinct branch_id from public.batches where org_id = $1", [a.orgId]);
    expect(visible.map((v) => v.branch_id)).toEqual([a.branchId]);
    await expectError(rpc(mgr, "dashboard_summary", a.orgId, branch2, isoDate(-1), isoDate(0)), /permission_denied/);
    await expectError(rpc(mgr, "open_cash_session", branch2, 0), /permission_denied/);
    await expectError(
      rpc(mgr, "request_stock_adjustment", branch2, "x", [{ batch_id: (await admin<{ id: string }>("select id from public.batches where branch_id = $1", [branch2]))[0]!.id, qty_change: -1, reason_code: "damaged" }]),
      /permission_denied/,
    );
    const summary = await rpc<{ branches: { branch_id: string }[] }>(mgr, "dashboard_summary", a.orgId, null, isoDate(-1), isoDate(0));
    expect(summary.branches.map((x) => x.branch_id)).toEqual([a.branchId]);
  });
});

describe("Role permissions", () => {
  it("cashiers cannot see purchase costs", async () => {
    const cashier = await addMember(a, "cashier", a.branchId);
    await expectError(select(cashier, "select unit_cost from public.batches"), /permission denied/);
    expect(await select(cashier, "select * from public.v_batch_costs")).toHaveLength(0);
    expect(await select(cashier, "select * from public.sale_item_allocations")).toHaveLength(0);
    const visible = await select(cashier, "select id, qty_on_hand from public.batches where branch_id = $1", [a.branchId]);
    expect(visible.length).toBeGreaterThan(0);
    const summary = await rpc<{ gross_profit: number | null; inventory_value: number | null }>(cashier, "dashboard_summary", a.orgId, a.branchId, isoDate(-1), isoDate(0));
    expect(summary.gross_profit).toBeNull();
    expect(summary.inventory_value).toBeNull();
  });

  it("cashiers cannot read journal entries, patient prescriptions or the audit trail", async () => {
    const cashier = await addMember(a, "cashier", a.branchId);
    expect(await select(cashier, "select id from public.journal_entries")).toHaveLength(0);
    expect(await select(cashier, "select id from public.prescriptions")).toHaveLength(0);
    expect(await select(cashier, "select id from public.audit_events")).toHaveLength(0);
  });

  it("ledger tables cannot be written directly by any API role", async () => {
    await expectError(select(a.owner, "insert into public.stock_movements (org_id, branch_id, batch_id, product_id, movement_type, qty_change, unit_cost, reference_type) select org_id, branch_id, id, product_id, 'adjustment_in', 5, 0, 'x' from public.batches limit 1"), /permission denied|row-level security/);
    // No UPDATE policy exists on sales: the statement affects zero rows.
    await select(a.owner, "update public.sales set notes = 'tampered'");
    expect(await admin("select 1 from public.sales where notes = 'tampered'")).toHaveLength(0);
    await expectError(select(a.owner, "insert into public.journal_entries (org_id, entry_number, entry_date, source_type) values ($1, 'X', current_date, 'manual')", [a.orgId]), /permission denied|row-level security/);
  });

  it("staff management: invitations, role assignment and owner protection", async () => {
    const admin1 = await addMember(a, "administrator");
    const invitee = await createUser("invitee");
    const email = await userEmail(invitee);
    const inv = await rpc<string>(admin1, "create_staff_invitation", a.orgId, email, "New Cashier", [a.roles.cashier], a.branchId);
    expect(inv).toBeTruthy();
    await expectError(rpc(admin1, "create_staff_invitation", a.orgId, "x@y.zz", "X", [a.roles.owner], null), /only owners/);
    expect(await rpc<number>(invitee, "accept_pending_invitations")).toBe(1);
    const perms = await select<{ permission_code: string }>(invitee, "select permission_code from public.my_permissions($1)", [a.orgId]);
    expect(perms.map((p) => p.permission_code)).toContain("sales.create");
    expect(perms.map((p) => p.permission_code)).not.toContain("inventory.adjust");
    await expectError(rpc(admin1, "set_member_status", a.orgId, a.owner, "suspended"), /permission_denied/);
    await rpc(admin1, "set_member_status", a.orgId, invitee, "suspended");
    expect(await select(invitee, "select id from public.products where org_id = $1", [a.orgId])).toHaveLength(0);
    await expectError(
      rpc(invitee, "complete_sale", saleInput(a, [{ product_id: a.paracetamol, quantity: 1 }], [{ payment_method_id: a.cash, amount: 200 }])),
      /permission_denied/,
    );
  });
});
