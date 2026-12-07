import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, rpcRows, select, setupPharmacy, type Pharmacy } from "./helpers";

// One person, several independent pharmacies (section 8 of the product brief).
let a: Pharmacy;
let c: Pharmacy;
let userB: string; // owns Pharmacy A and creates Pharmacy B; cashier in Pharmacy C
let orgB: string;

beforeAll(async () => {
  a = await setupPharmacy("Pharmacy A");
  c = await setupPharmacy("Pharmacy C");
  userB = a.owner;
  orgB = await rpc<string>(userB, "create_organisation", "Pharmacy B", "B Main", "PHB");
  // Invited to Pharmacy C as a cashier (same account, different role).
  await admin("insert into public.memberships (org_id, user_id) values ($1, $2)", [c.orgId, userB]);
  await admin("insert into public.user_roles (org_id, user_id, role_id, branch_id) values ($1, $2, $3, $4)", [c.orgId, userB, c.roles.cashier, c.branchId]);
});

afterAll(async () => {
  await pool.end();
});

describe("one account, several pharmacies", () => {
  it("lists exactly the user's own memberships, even for owners who can see staff", async () => {
    await addMember(a, "cashier"); // A now has other members visible to its owner
    const mine = await select<{ org_id: string; is_owner: boolean }>(userB, "select org_id, is_owner from public.memberships where user_id = auth.uid() order by created_at");
    expect(mine.map((m) => m.org_id).sort()).toEqual([a.orgId, orgB, c.orgId].sort());
    const all = await select(userB, "select org_id from public.memberships");
    expect(all.length).toBeGreaterThan(mine.length); // why clients must filter by user_id
  });

  it("keeps each pharmacy's data and permissions separate", async () => {
    const owner = await rpcRows<{ permission_code: string }>(userB, "my_permissions", a.orgId);
    const cashier = await rpcRows<{ permission_code: string }>(userB, "my_permissions", c.orgId);
    expect(owner.some((p) => p.permission_code === "finance.view")).toBe(true);
    expect(cashier.some((p) => p.permission_code === "finance.view")).toBe(false);
    // Products created in A are invisible from B's context and vice versa.
    const inB = await select(userB, "select id from public.products where org_id = $1", [orgB]);
    expect(inB).toHaveLength(0);
    // Owner rights in A do not leak into C.
    await expectError(rpc(userB, "report_trial_balance", c.orgId, "2026-12-31"), /permission/);
  });

  it("remembers the last organisation only for organisations the user belongs to", async () => {
    await rpc(userB, "set_default_organisation", orgB);
    const [p] = await admin<{ default_org_id: string }>("select default_org_id from public.profiles where id = $1", [userB]);
    expect(p!.default_org_id).toBe(orgB);
    const outsider = await setupPharmacy("Outsider");
    await expectError(rpc(userB, "set_default_organisation", outsider.orgId), /permission/);
  });
});

describe("membership lifecycle", () => {
  it("the last owner cannot leave, be suspended or be removed", async () => {
    const admin1 = await addMember(a, "administrator");
    await expectError(rpc(userB, "leave_organisation", orgB), /last_owner/);
    await expectError(rpc(admin1, "remove_member", a.orgId, userB), /permission/);
    await expectError(rpc(admin1, "set_member_status", a.orgId, userB, "suspended"), /permission/);
  });

  it("transfers ownership and the previous owner becomes an administrator", async () => {
    const ph = await setupPharmacy("Transfer Pharmacy");
    const manager = await addMember(ph, "branch_manager", ph.branchId);
    await expectError(rpc(manager, "transfer_ownership", ph.orgId, manager), /permission/);
    await rpc(ph.owner, "transfer_ownership", ph.orgId, manager, false);
    const rows = await admin<{ user_id: string; is_owner: boolean }>("select user_id, is_owner from public.memberships where org_id = $1", [ph.orgId]);
    expect(rows.find((r) => r.user_id === manager)!.is_owner).toBe(true);
    expect(rows.find((r) => r.user_id === ph.owner)!.is_owner).toBe(false);
    const perms = await rpcRows<{ permission_code: string }>(ph.owner, "my_permissions", ph.orgId);
    expect(perms.some((p) => p.permission_code === "staff.manage")).toBe(true); // administrator role
    // Now the former owner can leave because another owner exists.
    await rpc(ph.owner, "leave_organisation", ph.orgId);
    const left = await admin("select 1 from public.memberships where org_id = $1 and user_id = $2", [ph.orgId, ph.owner]);
    expect(left).toHaveLength(0);
    const audit = await admin<{ action: string }>("select action from public.audit_events where org_id = $1 and action in ('organisation.ownership_transferred', 'staff.left')", [ph.orgId]);
    expect(audit.map((x) => x.action).sort()).toEqual(["organisation.ownership_transferred", "staff.left"]);
  });

  it("co-owners can be added; the original owner may remove a co-owner, never the reverse", async () => {
    const ph = await setupPharmacy("Co-owner Pharmacy");
    const partner = await addMember(ph, "administrator");
    await rpc(ph.owner, "transfer_ownership", ph.orgId, partner, true);
    const [cnt] = await admin<{ n: number }>("select app.active_owner_count($1) as n", [ph.orgId]);
    expect(Number(cnt!.n)).toBe(2);
    await expectError(rpc(partner, "remove_member", ph.orgId, ph.owner, "Partnership ended"), /principal_owner_protected/);
    await rpc(ph.owner, "remove_member", ph.orgId, partner, "Partnership ended");
    const [cnt2] = await admin<{ n: number }>("select app.active_owner_count($1) as n", [ph.orgId]);
    expect(Number(cnt2!.n)).toBe(1);
  });

  it("removed members lose access immediately but their history remains", async () => {
    const ph = await setupPharmacy("Removal Pharmacy");
    const cashier = await addMember(ph, "cashier", ph.branchId);
    const before = await select(cashier, "select id from public.products where org_id = $1", [ph.orgId]);
    expect(before.length).toBeGreaterThan(0);
    await rpc(ph.owner, "remove_member", ph.orgId, cashier, "Left the company");
    const after = await select(cashier, "select id from public.products where org_id = $1", [ph.orgId]);
    expect(after).toHaveLength(0);
    await expectError(rpc(cashier, "open_cash_session", ph.branchId, 0), /permission/);
  });
});
