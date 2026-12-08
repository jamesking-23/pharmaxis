import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
beforeAll(async () => { ph = await setupPharmacy("Owner Follows Roles"); });
afterAll(async () => { await pool.end(); });

const isOwner = async (user: string) =>
  (await admin<{ is_owner: boolean }>("select is_owner from public.memberships where org_id = $1 and user_id = $2", [ph.orgId, user]))[0]!.is_owner;
const roles = (...a: { role_id: string; branch_id: string | null }[]) => JSON.stringify(a);

describe("ownership follows the Owner role", () => {
  it("changing a co-owner's role to Cashier removes their ownership and owner powers", async () => {
    const co = await addMember(ph, "pharmacist", ph.branchId);
    await rpc(ph.owner, "transfer_ownership", ph.orgId, co, true);
    expect(await isOwner(co)).toBe(true);

    await rpc(ph.owner, "set_member_roles", ph.orgId, co, roles({ role_id: ph.roles.cashier!, branch_id: ph.branchId }));
    expect(await isOwner(co)).toBe(false);
    // No longer all-powerful: a cashier cannot view finance.
    const [p] = await select<{ ok: boolean }>(co, "select app.has_permission($1, 'finance.view') as ok", [ph.orgId]);
    expect(p!.ok).toBe(false);
    const [a] = await admin<{ n: string }>("select count(*)::text as n from public.audit_events where org_id = $1 and action = 'organisation.owner_removed' and entity_id = $2", [ph.orgId, co]);
    expect(a!.n).toBe("1");
  });

  it("giving someone the Owner role makes them a co-owner; it cannot be limited to a branch", async () => {
    const m = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(ph.owner, "set_member_roles", ph.orgId, m, roles({ role_id: ph.roles.owner!, branch_id: ph.branchId })), /owner_role_must_be_org_wide/);
    await rpc(ph.owner, "set_member_roles", ph.orgId, m, roles({ role_id: ph.roles.owner!, branch_id: null }));
    expect(await isOwner(m)).toBe(true);
  });

  it("the original owner cannot drop their own Owner role", async () => {
    await expectError(rpc(ph.owner, "set_member_roles", ph.orgId, ph.owner, roles({ role_id: ph.roles.cashier!, branch_id: null })), /principal_owner_must_stay_owner/);
    expect(await isOwner(ph.owner)).toBe(true);
  });
});
