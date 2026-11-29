import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, expectError, pool, rpc, select, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
let cashier: string;
let manager: string;

beforeAll(async () => {
  ph = await setupPharmacy("Photo Pharmacy");
  other = await setupPharmacy("Other Photo Pharmacy");
  cashier = await addMember(ph, "cashier", ph.branchId);
  manager = await addMember(ph, "administrator");
});
afterAll(async () => {
  await pool.end();
});

describe("profile photos", () => {
  it("users set their own photo; administrators can set staff photos", async () => {
    await rpc(cashier, "set_profile_photo", cashier, `${cashier}/a.webp`);
    await rpc(manager, "set_profile_photo", cashier, `${cashier}/b.webp`);
    const [p] = await admin<{ avatar_path: string }>("select avatar_path from public.profiles where id = $1", [cashier]);
    expect(p!.avatar_path).toBe(`${cashier}/b.webp`);
  });

  it("refuses non-admins, other pharmacies, owners' photos by non-owners and foreign paths", async () => {
    await expectError(rpc(cashier, "set_profile_photo", manager, `${manager}/x.webp`), /permission/);
    await expectError(rpc(other.owner, "set_profile_photo", cashier, `${cashier}/x.webp`), /permission/);
    await expectError(rpc(manager, "set_profile_photo", ph.owner, `${ph.owner}/x.webp`), /permission/);
    await expectError(rpc(cashier, "set_profile_photo", cashier, `${manager}/x.webp`), /invalid_photo_path/);
  });

  it("users can no longer change their own email or other protected profile columns", async () => {
    await expectError(select(cashier, "update public.profiles set email = 'boss@example.com' where id = auth.uid()"), /permission denied/);
    await select(cashier, "update public.profiles set full_name = 'Renamed Cashier' where id = auth.uid()");
    const [p] = await admin<{ full_name: string }>("select full_name from public.profiles where id = $1", [cashier]);
    expect(p!.full_name).toBe("Renamed Cashier");
  });

  it("storage policies: colleagues can read, outsiders cannot; only managers can write", async () => {
    const [r1] = await select<{ ok: boolean }>(manager, "select app.shares_org_with($1) as ok", [cashier]);
    const [r2] = await select<{ ok: boolean }>(other.owner, "select app.shares_org_with($1) as ok", [cashier]);
    const [w1] = await select<{ ok: boolean }>(cashier, "select app.can_manage_profile($1) as ok", [manager]);
    expect([r1!.ok, r2!.ok, w1!.ok]).toEqual([true, false, false]);
  });
});
