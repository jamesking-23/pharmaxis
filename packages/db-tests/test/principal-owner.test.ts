import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
beforeAll(async () => { ph = await setupPharmacy("Principal Owner"); });
afterAll(async () => { await pool.end(); });

const principal = async (org: string) =>
  (await admin<{ principal_owner_id: string }>("select principal_owner_id from public.organisations where id = $1", [org]))[0]!.principal_owner_id;

describe("principal (original) owner", () => {
  it("is the creator of the pharmacy", async () => {
    expect(await principal(ph.orgId)).toBe(ph.owner);
  });

  it("a promoted co-owner cannot remove, suspend, re-role or replace the principal owner", async () => {
    const co = await addMember(ph, "pharmacist", ph.branchId);
    await rpc(ph.owner, "transfer_ownership", ph.orgId, co, true);
    await expectError(rpc(co, "remove_member", ph.orgId, ph.owner, null), /principal_owner_protected/);
    await expectError(rpc(co, "set_member_status", ph.orgId, ph.owner, "suspended"), /principal_owner_protected/);
    await expectError(rpc(co, "set_member_roles", ph.orgId, ph.owner, JSON.stringify([{ role_id: ph.roles.cashier, branch_id: null }])), /principal_owner_protected/);
    const [can] = await select<{ ok: boolean }>(co, "select app.can_manage_profile($1) as ok", [ph.owner]);
    expect(can!.ok).toBe(false);
    // Still a member and still the principal owner.
    const [m] = await admin<{ is_owner: boolean; status: string }>("select is_owner, status from public.memberships where org_id = $1 and user_id = $2", [ph.orgId, ph.owner]);
    expect(m).toMatchObject({ is_owner: true, status: "active" });
    expect(await principal(ph.orgId)).toBe(ph.owner);
    // A co-owner stepping down by full transfer does not move the principal position.
    const other = await addMember(ph, "cashier", ph.branchId);
    await rpc(co, "transfer_ownership", ph.orgId, other, false);
    expect(await principal(ph.orgId)).toBe(ph.owner);
  });

  it("the principal owner can still manage co-owners, and hands the position on with a full transfer", async () => {
    const p2 = await setupPharmacy("Principal Transfer");
    const co = await addMember(p2, "pharmacist", p2.branchId);
    await rpc(p2.owner, "transfer_ownership", p2.orgId, co, true);
    await rpc(p2.owner, "set_member_status", p2.orgId, co, "suspended");
    await rpc(p2.owner, "set_member_status", p2.orgId, co, "active");
    await rpc(p2.owner, "transfer_ownership", p2.orgId, co, false);
    expect(await principal(p2.orgId)).toBe(co);
    // Now the former principal (an administrator) cannot touch the new principal.
    await expectError(rpc(p2.owner, "remove_member", p2.orgId, co, null), /principal_owner_protected|permission_denied/);
  });
});

describe("product category is required", () => {
  it("rejects a new product without a category, from the RPC and from a direct insert", async () => {
    await expectError(rpc(ph.owner, "create_product", ph.orgId, { name: "No Category", base_unit: "tablet", selling_price: 10 }, "[]"), /category_required/);
    await expectError(select(ph.owner, "insert into public.products (org_id, sku, name, selling_price) values ($1, 'NOCAT1', 'No Cat', 5)", [ph.orgId]), /category_required/);
  });

  it("does not let a category be cleared, but leaves old uncategorised products editable", async () => {
    await expectError(select(ph.owner, "update public.products set category_id = null where id = $1", [ph.paracetamol]), /category_required/);
    await admin("update public.products set category_id = null where id = $1", [ph.amoxicillin]);
    await select(ph.owner, "update public.products set selling_price = 600 where id = $1", [ph.amoxicillin]);
    const [p] = await admin<{ selling_price: string }>("select selling_price from public.products where id = $1", [ph.amoxicillin]);
    expect(Number(p!.selling_price)).toBe(600);
  });
});
