import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  addStock,
  admin,
  createProduct,
  createUser,
  expectError,
  isoDate,
  pool,
  randomUUID,
  rpc,
  rpcRows,
  saleInput,
  select,
  setupPharmacy,
  type Pharmacy,
} from "./helpers";

type Access = { access_status: string; state: string; trial_ends_at: string | null; paid_until: string | null; can_write?: boolean; lifetime?: boolean; payment_instructions?: string | null };

let platformAdmin: string;

beforeAll(async () => {
  platformAdmin = await createUser("platform");
  await admin("insert into public.platform_staff (user_id, role) values ($1, 'admin')", [platformAdmin]);
});

afterAll(async () => {
  await admin("update public.platform_settings set offline_grace_hours = 72, trial_days = 14, payment_instructions = null");
  await pool.end();
});

async function stocked(name: string): Promise<Pharmacy> {
  const ph = await setupPharmacy(name);
  await addStock(ph.owner, ph.branchId, [{ product_id: ph.paracetamol, batch_number: `G${Date.now()}`, expiry_date: isoDate(400), qty: 100, unit_cost: 100 }]);
  return ph;
}

function sell(ph: Pharmacy) {
  return rpc(ph.owner, "complete_sale", saleInput(ph, [{ product_id: ph.paracetamol, quantity: 1, unit_price: 200 }], [{ payment_method_id: ph.cash, amount: 200 }]));
}

async function endTrial(ph: Pharmacy, hoursAgo: number) {
  await admin("update public.organisations set trial_ends_at = now() - make_interval(hours => $2) where id = $1", [ph.orgId, hoursAgo]);
}

describe("Pharmacy access gate", () => {
  it("a new pharmacy starts on a 14-day trial and can sell", async () => {
    const ph = await stocked("Trial Pharmacy");
    const [o] = await admin<{ access_status: string; days: number }>(
      "select access_status, round(extract(epoch from trial_ends_at - now()) / 86400)::int days from public.organisations where id = $1",
      [ph.orgId],
    );
    expect(o).toEqual({ access_status: "trial", days: 14 });
    await sell(ph);
    const a = await rpc<Access>(ph.owner, "my_org_access", ph.orgId);
    expect(a.state).toBe("trial");
    expect(a.can_write).toBe(true);
  });

  it("after the trial ends the pharmacy is read-only: no sales, no new data, reads still work", async () => {
    const ph = await stocked("Expired Pharmacy");
    await endTrial(ph, 200);
    await expectError(sell(ph), /account_inactive/);
    await expectError(createProduct(ph.owner, ph.orgId, { sku: "NEW1", name: "New thing", price: 100 }), /account_inactive/);
    await expectError(
      select(ph.owner, "insert into public.suppliers (org_id, name) values ($1, 'Late Supplier')", [ph.orgId]),
      /account_inactive/,
    );
    await expectError(select(ph.owner, "update public.products set selling_price = 999 where id = $1", [ph.paracetamol]), /account_inactive/);
    const rows = await select<{ id: string }>(ph.owner, "select id from public.products where org_id = $1", [ph.orgId]);
    expect(rows.length).toBeGreaterThan(0);
    const a = await rpc<Access>(ph.owner, "my_org_access", ph.orgId);
    expect(a).toMatchObject({ state: "pending_payment", can_write: false });
    // Nothing was deleted.
    const [s] = await admin<{ n: number }>("select count(*)::int n from public.batches where org_id = $1", [ph.orgId]);
    expect(s!.n).toBe(1);
  });

  it("an owner cannot change their own pharmacy's access", async () => {
    const ph = await setupPharmacy("Sneaky Pharmacy");
    await expectError(
      select(ph.owner, "update public.organisations set access_status = 'active', paid_until = null where id = $1", [ph.orgId]),
      /permission_denied/,
    );
    await expectError(
      select(ph.owner, "update public.organisations set trial_ends_at = now() + interval '5 years' where id = $1", [ph.orgId]),
      /permission_denied/,
    );
    // Other details are still editable.
    await select(ph.owner, "update public.organisations set phone = '0700000000' where id = $1", [ph.orgId]);
  });

  it("a new pharmacy cannot pick its own access when it is created", async () => {
    const [o] = await admin<{ access_status: string; paid_until: string | null }>(
      "insert into public.organisations (name, access_status, paid_until) values ('Direct Insert', 'active', null) returning access_status, paid_until",
    );
    expect(o).toEqual({ access_status: "trial", paid_until: null });
  });

  it("offline sales made before access ended are accepted within the grace period", async () => {
    const ph = await stocked("Grace Pharmacy");
    const device = (await rpcRows<{ id: string }>(ph.owner, "register_device", ph.branchId, "Counter", "pwa", "test"))[0]!.id;
    const op = (minutesAgo: number) => ({
      op_id: randomUUID(),
      type: "sale.complete",
      payload: {
        origin: "offline",
        sold_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
        items: [{ product_id: ph.paracetamol, quantity: 1, unit_price: 200 }],
        payments: [{ payment_method_id: ph.cash, amount: 200 }],
      },
    });
    await endTrial(ph, 1);
    const res = await rpc<{ status: string; error?: string }[]>(ph.owner, "sync_push", device, [op(120), op(30)]);
    expect(res.map((r) => `${r.status}:${r.error ?? ""}`)).toEqual(["applied:", expect.stringMatching(/^rejected:.*account_inactive/)]);
    expect(res[1]!.error).toMatch(/account_inactive/);

    await endTrial(ph, 100); // past the 72-hour grace
    const late = await rpc<{ status: string; error?: string }[]>(ph.owner, "sync_push", device, [op(200 * 60)]);
    expect(late[0]!.status).toBe("rejected");
  });

  it("only PharmAxis admins can use the platform functions", async () => {
    const ph = await setupPharmacy("Not Admin");
    const support = await createUser("support");
    await admin("insert into public.platform_staff (user_id, role) values ($1, 'support')", [support]);
    for (const user of [ph.owner, support]) {
      await expectError(rpc(user, "platform_grant_access", ph.orgId, "lifetime", null, 0, null, null), /permission_denied/);
      await expectError(rpc(user, "platform_suspend", ph.orgId, "x"), /permission_denied/);
      await expectError(rpc(user, "platform_list_pharmacies"), /permission_denied/);
      await expectError(rpc(user, "platform_update_settings", 30, 0, "x"), /permission_denied/);
    }
    const logs = await select(ph.owner, "select * from public.platform_actions");
    expect(logs).toEqual([]);
  });

  it("granting 1 month, then 2 more months from the current end, then lifetime", async () => {
    const ph = await stocked("Paying Pharmacy");
    await endTrial(ph, 200);
    const one = await rpc<Access>(platformAdmin, "platform_grant_access", ph.orgId, "1m", null, 50000, "MM-123", "January");
    expect(one.state).toBe("active");
    await sell(ph);

    const two = await rpc<Access>(platformAdmin, "platform_grant_access", ph.orgId, "2m", null, 100000, "MM-124", null);
    const [gap] = await admin<{ months: number }>(
      "select round(extract(epoch from ($2::timestamptz - $1::timestamptz)) / 86400 / 30)::int months",
      [one.paid_until, two.paid_until],
    );
    expect(gap!.months).toBe(2);

    const life = await rpc<Access>(platformAdmin, "platform_grant_access", ph.orgId, "lifetime", null, 0, null, "Partner");
    expect(life).toMatchObject({ state: "active", paid_until: null });
    const mine = await rpc<Access>(ph.owner, "my_org_access", ph.orgId);
    expect(mine).toMatchObject({ lifetime: true, can_write: true });

    const pays = await admin<{ amount: string; period: string }>("select amount::text, period from public.platform_payments where org_id = $1 order by id", [ph.orgId]);
    expect(pays).toEqual([
      { amount: "50000.00", period: "1m" },
      { amount: "100000.00", period: "2m" },
    ]);
    const acts = await admin<{ action: string }>("select action from public.platform_actions where org_id = $1 order by id", [ph.orgId]);
    expect(acts.map((a) => a.action)).toEqual(["grant_access", "grant_access", "grant_access"]);
    const audit = await select<{ action: string }>(ph.owner, "select action from public.audit_events where org_id = $1 and action like 'platform.%'", [ph.orgId]);
    expect(audit).toHaveLength(3);
    await expectError(admin("delete from public.platform_payments where org_id = $1", [ph.orgId]), /append-only/);
  });

  it("a custom earlier date shortens access", async () => {
    const ph = await setupPharmacy("Shortened");
    await rpc(platformAdmin, "platform_grant_access", ph.orgId, "12m", null, 0, null, null);
    const past = new Date(Date.now() - 86400_000).toISOString();
    const a = await rpc<Access>(platformAdmin, "platform_grant_access", ph.orgId, "custom", past, 0, null, "Correction");
    expect(a.state).toBe("pending_payment");
  });

  it("suspending blocks writes; reinstating restores the earlier status", async () => {
    const ph = await stocked("Held Pharmacy");
    await expectError(rpc(platformAdmin, "platform_suspend", ph.orgId, " "), /reason_required/);
    await rpc(platformAdmin, "platform_suspend", ph.orgId, "Chargeback");
    await expectError(sell(ph), /account_suspended/);
    const back = await rpc<Access>(platformAdmin, "platform_reinstate", ph.orgId, null);
    expect(back).toMatchObject({ access_status: "trial", state: "trial" });
    await sell(ph);
  });

  it("the trial can be extended", async () => {
    const ph = await stocked("Extended Pharmacy");
    await endTrial(ph, 5);
    await expectError(sell(ph), /account_inactive/);
    const until = new Date(Date.now() + 7 * 86400_000).toISOString();
    await rpc(platformAdmin, "platform_extend_trial", ph.orgId, until, "Asked nicely");
    await sell(ph);
  });

  it("the console lists pharmacies with activity, and only owners see payment instructions", async () => {
    const ph = await stocked("Listed Pharmacy");
    await sell(ph);
    await rpc(platformAdmin, "platform_update_settings", 14, 72, "Pay to MTN 0770 000000");
    const rows = await rpcRows<{ id: string; state: string; sales_30d: string; branches: string; owner_email: string | null }>(platformAdmin, "platform_list_pharmacies");
    const row = rows.find((r) => r.id === ph.orgId)!;
    expect(row).toMatchObject({ state: "trial" });
    expect(Number(row.sales_30d)).toBe(1);
    expect(Number(row.branches)).toBe(1);
    expect((await rpc<Access>(ph.owner, "my_org_access", ph.orgId)).payment_instructions).toBe("Pay to MTN 0770 000000");
    const cashier = await addMember(ph, "cashier", ph.branchId);
    expect((await rpc<Access>(cashier, "my_org_access", ph.orgId)).payment_instructions).toBeNull();
    await expectError(rpc(cashier, "my_org_access", randomUUID()), /permission_denied/);
  });

  it("the console's activity feed is admin-only and shows the pharmacy's audit log", async () => {
    const ph = await stocked("Watched Pharmacy");
    await sell(ph);
    const rows = await rpcRows<{ action: string; summary: string | null; actor_name: string | null }>(platformAdmin, "platform_org_activity", ph.orgId, 10);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(10);
    await expectError(rpc(ph.owner, "platform_org_activity", ph.orgId, 10), /permission_denied/);
  });

  it("every business table with org_id is gated or deliberately exempt", async () => {
    const rows = await admin<{ table_name: string }>(
      `select c.table_name from information_schema.columns c
         join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
        where c.table_schema = 'public' and c.column_name = 'org_id'
          and not exists (select 1 from pg_trigger g where g.tgrelid = ('public.' || c.table_name)::regclass
                           and g.tgname = 'a0_gate_' || c.table_name)
          and c.table_name <> all (app.gate_exempt_tables())
          and c.table_name not like 'platform\\_%'`,
    );
    expect(rows).toEqual([]);
  });
});
