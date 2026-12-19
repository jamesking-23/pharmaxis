import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  addStock,
  admin,
  assertJournalBalanced,
  assertLedgerConsistent,
  batchesOf,
  expectError,
  isoDate,
  pool,
  rpc,
  saleInput,
  select,
  setupPharmacy,
  type Pharmacy,
} from "./helpers";

let ph: Pharmacy;
let supplierId: string;

beforeAll(async () => {
  ph = await setupPharmacy("Purchasing Pharmacy");
  const [s] = await select<{ id: string }>(
    ph.owner,
    "insert into public.suppliers (org_id, name, payment_terms_days) values ($1, 'Kampala Pharma Distributors', 30) returning id",
    [ph.orgId],
  );
  supplierId = s!.id;
});

afterAll(async () => {
  await assertLedgerConsistent(ph.orgId);
  await assertJournalBalanced(ph.orgId);
  await pool.end();
});

describe("Purchase orders and goods receiving", () => {
  it("handles approval, partial receipt (scenario 5) and payables", async () => {
    const officer = await addMember(ph, "inventory_officer", ph.branchId);
    const manager = await addMember(ph, "branch_manager", ph.branchId);
    const poId = await rpc<string>(officer, "save_purchase_order", null, ph.branchId, supplierId, isoDate(7), "Monthly order", [
      { product_id: ph.paracetamol, qty_ordered: 1000, unit_cost_estimate: 50 },
      { product_id: ph.amoxicillin, qty_ordered: 200, unit_cost_estimate: 150 },
    ]);
    // Goods cannot be received against an unapproved order.
    await expectError(
      rpc(officer, "save_goods_receipt", null, ph.branchId, supplierId, poId, "INV-1", isoDate(0), isoDate(0), null, [
        { product_id: ph.paracetamol, batch_number: "P-001", expiry_date: isoDate(500), qty_received: 10, unit_cost: 50 },
      ]),
      /purchase_order_not_approved/,
    );
    await rpc(officer, "submit_purchase_order", poId);
    await expectError(rpc(officer, "decide_purchase_order", poId, true, null), /permission_denied/);
    await rpc(manager, "decide_purchase_order", poId, true, "Approved");

    const lines = await admin<{ id: string; product_id: string }>("select id, product_id from public.purchase_order_lines where po_id = $1", [poId]);
    const pcmLine = lines.find((l) => l.product_id === ph.paracetamol)!;
    const grnId = await rpc<string>(officer, "save_goods_receipt", null, ph.branchId, supplierId, poId, "INV-1", isoDate(0), isoDate(0), "Short delivery", [
      { po_line_id: pcmLine.id, product_id: ph.paracetamol, batch_number: "P-001", expiry_date: isoDate(500), qty_received: 600, qty_free: 50, unit_cost: 50, discrepancy_note: "400 back-ordered" },
    ]);
    // Draft receipts do not touch stock.
    expect(await batchesOf(ph.paracetamol, ph.branchId)).toHaveLength(0);
    await rpc(officer, "post_goods_receipt", grnId);
    await expectError(rpc(officer, "post_goods_receipt", grnId), /receipt_already_posted/);

    const [batch] = await batchesOf(ph.paracetamol, ph.branchId);
    expect(batch!.qty_on_hand).toBe(650);
    // Free goods blend the cost: 600 × 50 / 650
    expect(batch!.unit_cost).toBeCloseTo(46.1538, 4);
    const [po] = await admin<{ status: string }>("select status from public.purchase_orders where id = $1", [poId]);
    expect(po!.status).toBe("partially_received");
    const [inv] = await admin<{ id: string; amount: number; due_date: string }>(
      "select id, amount, due_date::text from public.supplier_invoices where goods_receipt_id = $1",
      [grnId],
    );
    expect(inv!.amount).toBe(30000);
    expect(inv!.due_date).toBe(isoDate(30));

    const [bal] = await select<{ balance_due: number }>(ph.owner, "select balance_due from public.v_supplier_balances where supplier_id = $1", [supplierId]);
    expect(bal!.balance_due).toBe(30000);
    await expectError(
      rpc(ph.owner, "record_supplier_payment", ph.branchId, supplierId, 40000, ph.cash, isoDate(0), "REF", inv!.id),
      /payment_exceeds_invoice_balance/,
    );
    await rpc(ph.owner, "record_supplier_payment", ph.branchId, supplierId, 10000, ph.cash, isoDate(0), "CHQ 001", inv!.id);
    const [bal2] = await select<{ balance_due: number }>(ph.owner, "select balance_due from public.v_supplier_balances where supplier_id = $1", [supplierId]);
    expect(bal2!.balance_due).toBe(20000);

    // Purchase return of 10 units reduces payable by the batch cost.
    await rpc(ph.owner, "create_purchase_return", ph.branchId, supplierId, "Damaged in transit", [{ batch_id: batch!.id, qty: 10 }], inv!.id);
    const [bal3] = await select<{ balance_due: number }>(ph.owner, "select balance_due from public.v_supplier_balances where supplier_id = $1", [supplierId]);
    expect(bal3!.balance_due).toBeCloseTo(20000 - 461.54, 2);
  });

  it("rejects receipt of already-expired stock and requires expiry for tracked products", async () => {
    await expectError(
      rpc(ph.owner, "save_goods_receipt", null, ph.branchId, supplierId, null, null, null, isoDate(0), null, [
        { product_id: ph.paracetamol, batch_number: "NOEXP", qty_received: 10, unit_cost: 50 },
      ]),
      /expiry_date_required/,
    );
    const grn = await rpc<string>(ph.owner, "save_goods_receipt", null, ph.branchId, supplierId, null, null, null, isoDate(0), null, [
      { product_id: ph.paracetamol, batch_number: "EXPIRED", expiry_date: isoDate(-1), qty_received: 10, unit_cost: 50 },
    ]);
    await expectError(rpc(ph.owner, "post_goods_receipt", grn), /cannot_receive_expired_stock/);
  });
});

describe("Stock adjustments with segregation of duties", () => {
  it("unauthorised users cannot adjust (scenario 10); requester cannot self-approve", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const officer = await addMember(ph, "inventory_officer", ph.branchId);
    const manager = await addMember(ph, "branch_manager", ph.branchId);
    const [batch] = await batchesOf(ph.paracetamol, ph.branchId);
    const before = batch!.qty_on_hand;
    await expectError(
      rpc(cashier, "request_stock_adjustment", ph.branchId, "Broken", [{ batch_id: batch!.id, qty_change: -2, reason_code: "damaged" }]),
      /permission_denied/,
    );
    await expectError(
      rpc(officer, "request_stock_adjustment", ph.branchId, "Wrong dir", [{ batch_id: batch!.id, qty_change: 2, reason_code: "damaged" }]),
      /reason_direction_mismatch/,
    );
    const adj = await rpc<string>(manager, "request_stock_adjustment", ph.branchId, "Broken bottles", [{ batch_id: batch!.id, qty_change: -2, reason_code: "damaged" }]);
    expect((await batchesOf(ph.paracetamol, ph.branchId))[0]!.qty_on_hand).toBe(before);
    await expectError(rpc(manager, "decide_stock_adjustment", adj, true, null), /self_approval_not_allowed/);
    await expectError(rpc(officer, "decide_stock_adjustment", adj, true, null), /permission_denied/);
    await rpc(ph.owner, "decide_stock_adjustment", adj, true, "OK");
    expect((await batchesOf(ph.paracetamol, ph.branchId))[0]!.qty_on_hand).toBe(before - 2);
    const audit = await admin("select 1 from public.audit_events where entity_id = $1 and action = 'adjustment.approved'", [adj]);
    expect(audit).toHaveLength(1);
  });
});

describe("Stocktake", () => {
  it("posts variances on approval (scenario 13)", async () => {
    const officer = await addMember(ph, "inventory_officer", ph.branchId);
    const stk = await rpc<string>(officer, "start_stocktake", ph.branchId, "Quarterly count", null);
    const lines = await admin<{ id: string; expected_qty: number; batch_id: string }>(
      "select id, expected_qty, batch_id from public.stocktake_lines where stocktake_id = $1",
      [stk],
    );
    expect(lines.length).toBeGreaterThan(0);
    await expectError(rpc(officer, "submit_stocktake", stk), /uncounted_lines_remain/);
    await rpc(officer, "record_stocktake_counts", stk, lines.map((l, i) => ({ line_id: l.id, counted_qty: i === 0 ? l.expected_qty - 5 : l.expected_qty })));
    await rpc(officer, "submit_stocktake", stk);
    await expectError(rpc(officer, "approve_stocktake", stk), /permission_denied/);
    await rpc(ph.owner, "approve_stocktake", stk);
    const [b] = await admin<{ qty_on_hand: number }>("select qty_on_hand from public.batches where id = $1", [lines[0]!.batch_id]);
    expect(b!.qty_on_hand).toBe(lines[0]!.expected_qty - 5);
    const mv = await admin<{ movement_type: string; qty_change: number }>(
      "select movement_type, qty_change from public.stock_movements where reference_id = $1",
      [stk],
    );
    expect(mv).toEqual([{ movement_type: "stocktake_loss", qty_change: -5 }]);
  });
});

describe("Branch transfers", () => {
  it("moves stock between branches with shortfall handling", async () => {
    const [b2] = await select<{ id: string }>(
      ph.owner,
      "insert into public.branches (org_id, code, name) values ($1, 'NTD', 'Ntinda Branch') returning id",
      [ph.orgId],
    );
    const trf = await rpc<string>(ph.owner, "create_stock_transfer", ph.branchId, b2!.id, "Rebalance", [{ product_id: ph.paracetamol, qty: 100 }]);
    await rpc(ph.owner, "dispatch_stock_transfer", trf);
    const [item] = await admin<{ id: string; qty_dispatched: number }>("select id, qty_dispatched from public.stock_transfer_items where transfer_id = $1", [trf]);
    expect(item!.qty_dispatched).toBe(100);
    await rpc(ph.owner, "receive_stock_transfer", trf, [{ item_id: item!.id, qty_received: 98 }]);
    const dest = await batchesOf(ph.paracetamol, b2!.id);
    expect(dest).toHaveLength(1);
    expect(dest[0]!.qty_on_hand).toBe(98);
    const [t] = await admin<{ status: string }>("select status from public.stock_transfers where id = $1", [trf]);
    expect(t!.status).toBe("received");
  });
});

describe("Disposal and expenses", () => {
  it("disposes stock with a register entry and journal", async () => {
    const [batch] = await batchesOf(ph.paracetamol, ph.branchId);
    const id = await rpc<string>(ph.owner, "dispose_stock", batch!.id, 3, "Damaged", "Incineration via licensed contractor", "J. Witness", "NDA-REF-1");
    const [rec] = await admin<{ qty: number }>("select qty from public.disposal_records where id = $1", [id]);
    expect(rec!.qty).toBe(3);
  });

  it("records and voids expenses with reversing entries", async () => {
    const [rent] = await admin<{ id: string }>("select id from public.accounts where org_id = $1 and code = '6000'", [ph.orgId]);
    const exp = await rpc<string>(ph.owner, "record_expense", ph.branchId, isoDate(0), rent!.id, 500000, ph.cash, "November rent", "Landlord");
    await rpc(ph.owner, "void_expense", exp, "Entered twice");
    const entries = await admin("select 1 from public.journal_entries where source_id = $1", [exp]);
    expect(entries).toHaveLength(2);
    await expectError(rpc(ph.owner, "void_expense", exp, "again"), /expense_not_posted/);
  });
});

describe("Financial reconciliation", () => {
  it("dashboard gross profit equals revenue minus COGS from batch costs, and trial balance nets to zero", async () => {
    await addStock(ph.owner, ph.branchId, [{ product_id: ph.amoxicillin, batch_number: "FIN", expiry_date: isoDate(300), qty: 100, unit_cost: 210 }]);
    const [cust] = await select<{ id: string }>(ph.owner, "insert into public.customers (org_id, full_name) values ($1, 'Recon Customer') returning id", [ph.orgId]);
    const rx = await rpc<string>(ph.owner, "create_prescription", {
      branch_id: ph.branchId,
      customer_id: cust!.id,
      prescriber_name: "Dr. Recon",
      prescription_date: isoDate(0),
      items: [{ product_id: ph.amoxicillin, prescribed_text: "Amoxicillin", dosage_instructions: "TDS", qty_prescribed: 10 }],
    });
    await rpc(ph.owner, "verify_prescription", rx, null);
    const [rxi] = await admin<{ id: string }>("select id from public.prescription_items where prescription_id = $1", [rx]);

    const before = await rpc<{ gross_profit: number; net_revenue: number; cogs: number; items_sold: number }>(ph.owner, "dashboard_summary", ph.orgId, null, isoDate(-1), isoDate(1));
    await rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.amoxicillin, quantity: 10, prescription_item_id: rxi!.id }], [{ payment_method_id: ph.cash, amount: 5000 }]));
    const after = await rpc<{ gross_profit: number; net_revenue: number; cogs: number; items_sold: number }>(ph.owner, "dashboard_summary", ph.orgId, null, isoDate(-1), isoDate(1));
    expect(after.net_revenue - before.net_revenue).toBe(5000);
    expect(after.cogs - before.cogs).toBe(2100);
    expect(after.gross_profit - before.gross_profit).toBe(2900);
    expect(Number(after.items_sold) - Number(before.items_sold)).toBe(10);

    const [totals] = await select<{ dr: number; cr: number }>(
      ph.owner,
      "select sum(debit) dr, sum(credit) cr from public.report_trial_balance($1, $2)",
      [ph.orgId, isoDate(1)],
    );
    expect(totals!.dr).toBe(totals!.cr);

    // Inventory account balance equals the valuation of batches (ledger ↔ GL reconciliation).
    const [gl] = await admin<{ bal: number }>(
      `select sum(l.debit - l.credit) bal from public.journal_lines l join public.accounts a on a.id = l.account_id
       where a.org_id = $1 and a.system_key = 'inventory'`,
      [ph.orgId],
    );
    const [stock] = await admin<{ val: number }>("select sum(round(qty_on_hand * unit_cost, 2)) val from public.batches where org_id = $1", [ph.orgId]);
    expect(Math.abs(gl!.bal - stock!.val)).toBeLessThan(1);

    const sales = await select<{ net_sales: number; items: number; transactions: number }>(ph.owner, "select * from public.report_sales($1, null, $2, $3, 'day')", [ph.orgId, isoDate(-1), isoDate(1)]);
    expect(sales.length).toBeGreaterThan(0);
    expect(sales.reduce((a, r) => a + Number(r.items), 0)).toBeGreaterThanOrEqual(10);
  });
});
