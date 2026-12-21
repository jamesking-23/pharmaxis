import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, asUser, createUser, expectError, pool, rpc, setupPharmacy, type Pharmacy } from "./helpers";

// Only owners add branches; staff PIN logins (system accounts) cannot create a pharmacy.
let ph: Pharmacy;

async function systemUser() {
  const id = randomUUID();
  await admin(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), '{}', $3, now(), now())`,
    [id, `o${randomUUID().slice(0, 8)}@pharmaxis.shop`, JSON.stringify({ provider: "email", system_account: true })],
  );
  return id;
}
const newPharmacy = (user: string) => rpc<string>(user, "create_organisation", "Mine", "Main", `M${randomUUID().slice(0, 4)}`);
const insertBranch = (user: string) =>
  asUser(user, (c) => c.query("insert into public.branches (org_id, code, name) values ($1, $2, 'Second')", [ph.orgId, "SEC" + String(Date.now() % 1000)]));

beforeAll(async () => {
  ph = await setupPharmacy("Owner Only");
});
afterAll(async () => {
  await pool.end();
});

describe("owner-only creation", () => {
  it("a staff PIN login cannot create a pharmacy; a normal account can", async () => {
    const staff = await systemUser();
    await expectError(newPharmacy(staff), /staff logins cannot create a pharmacy/);
    const person = await createUser("founder");
    expect(await newPharmacy(person)).toMatch(/[0-9a-f-]{36}/);
  });

  it("only the owner can add a branch, even if an administrator can manage branches", async () => {
    const adminUser = await addMember(ph, "administrator", null);
    await expectError(insertBranch(adminUser), /row-level security/);
    await insertBranch(ph.owner);
    const [row] = await admin<{ n: number }>("select count(*)::int as n from public.branches where org_id = $1", [ph.orgId]);
    expect(row!.n).toBe(2);
  });
});
