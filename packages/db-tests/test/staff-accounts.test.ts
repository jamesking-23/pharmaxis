import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, createUser, expectError, pool, rpc, rpcRows, setupPharmacy, type Pharmacy } from "./helpers";

// Staff system logins (<name>@pharmaxis.shop + PIN). The Auth user is created by the staff-auth
// Edge Function; here we insert it the same way (system_account app metadata, random password).
let ph: Pharmacy;
let other: Pharmacy;
const PIN = "482915";

async function systemUser(local: string, meta: Record<string, unknown> = { provider: "email", system_account: true }) {
  const id = randomUUID();
  await admin(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), '{}', $3, now(), now())`,
    [id, `${local}@pharmaxis.shop`, JSON.stringify(meta)],
  );
  return id;
}
const verify = async (email: string, pin: string) =>
  (await admin<{ r: { ok: boolean; code?: string; remaining?: number; user_id?: string } }>("select public.verify_staff_pin($1, $2) as r", [email, pin]))[0]!.r;
const uniq = () => `t${randomUUID().slice(0, 8)}`;

beforeAll(async () => {
  ph = await setupPharmacy("Staff Logins");
  other = await setupPharmacy("Other Pharmacy");
});
afterAll(async () => {
  await pool.end();
});

describe("staff system accounts", () => {
  it("suggests the full name, numbering it when the login is already taken anywhere", async () => {
    const base = `ivan${uniq().slice(1)}`;
    expect(await rpc(ph.owner, "suggest_staff_login", ph.orgId, `${base} Kayanja`)).toBe(`${base}kayanja`);
    await systemUser(`${base}kayanja`); // taken (in any pharmacy)
    expect(await rpc(other.owner, "suggest_staff_login", other.orgId, `${base} Kayanja`)).toBe(`${base}kayanja2`);
    await systemUser(`${base}kayanja2`);
    expect(await rpc(ph.owner, "suggest_staff_login", ph.orgId, `  ${base.toUpperCase()}   kayanja `)).toBe(`${base}kayanja3`);
    expect(await rpc(ph.owner, "suggest_staff_login", ph.orgId, "Émile N'Dour")).toBe("emilendour");
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "suggest_staff_login", ph.orgId, "Ivan"), /permission_denied/);
  });

  it("validates the login before an account is created", async () => {
    const local = uniq();
    expect(await rpc(ph.owner, "prepare_staff_account", ph.orgId, local.toUpperCase(), "Tracy Namutebi", [ph.roles.cashier], ph.branchId, PIN)).toBe(`${local}@pharmaxis.shop`);
    await expectError(rpc(ph.owner, "prepare_staff_account", ph.orgId, local, "Tracy", [ph.roles.cashier], null, "123456"), /weak_pin/);
    await expectError(rpc(ph.owner, "prepare_staff_account", ph.orgId, local, "Tracy", [ph.roles.cashier], null, "12ab56"), /invalid_pin/);
    await expectError(rpc(ph.owner, "prepare_staff_account", ph.orgId, "9lives", "Tracy", [ph.roles.cashier], null, PIN), /invalid_login_name/);
    await expectError(rpc(ph.owner, "prepare_staff_account", ph.orgId, local, "Tracy", [other.roles.cashier], null, PIN), /./);
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "prepare_staff_account", ph.orgId, local, "Tracy", [ph.roles.cashier], null, PIN), /permission_denied/);
    await expectError(rpc(cashier, "staff_login_available", ph.orgId, local), /permission_denied/);
  });

  it("provisions a new system account, then logs in with the PIN", async () => {
    const local = uniq();
    const user = await systemUser(local);
    expect(await rpc(ph.owner, "staff_login_available", ph.orgId, local)).toBe(false);
    await rpc(ph.owner, "provision_staff_account", ph.orgId, user, "Tracy Namutebi", [ph.roles.cashier], ph.branchId, PIN);
    const [m] = await admin<{ status: string }>("select status from public.memberships where org_id = $1 and user_id = $2", [ph.orgId, user]);
    expect(m!.status).toBe("active");
    const [cred] = await admin<{ pin_hash: string }>("select pin_hash from public.staff_credentials where user_id = $1", [user]);
    expect(cred!.pin_hash).not.toContain(PIN);
    expect((await verify(`${local}@pharmaxis.shop`, PIN)).ok).toBe(true);
    expect((await verify(`${local.toUpperCase()}@PharmAxis.shop`, PIN)).user_id).toBe(user);
    const logins = await rpcRows<{ login_email: string }>(ph.owner, "list_staff_logins", ph.orgId);
    expect(logins.map((l) => l.login_email)).toContain(`${local}@pharmaxis.shop`);
    await expectError(rpcRows(other.owner, "list_staff_logins", ph.orgId), /permission_denied/);
    // Cannot provision the same user twice.
    await expectError(rpc(ph.owner, "provision_staff_account", ph.orgId, user, "Again", [ph.roles.cashier], null, PIN), /not_a_new_system_account/);
  });

  it("never lets an administrator take over an existing or non-system account", async () => {
    const someone = await createUser("person"); // a normal account (own email + password)
    await expectError(rpc(ph.owner, "provision_staff_account", ph.orgId, someone, "X", [ph.roles.cashier], null, PIN), /not_a_new_system_account/);
    const noFlag = await systemUser(uniq(), { provider: "email" });
    await expectError(rpc(ph.owner, "provision_staff_account", ph.orgId, noFlag, "X", [ph.roles.cashier], null, PIN), /not_a_new_system_account/);
    const old = await systemUser(uniq());
    await admin("update auth.users set created_at = now() - interval '1 hour' where id = $1", [old]);
    await expectError(rpc(ph.owner, "provision_staff_account", ph.orgId, old, "X", [ph.roles.cashier], null, PIN), /not_a_new_system_account/);
    await expectError(rpc(ph.owner, "reset_staff_pin", ph.orgId, someone, "735184"), /not_a_system_account/);
    expect((await admin("select public.verify_staff_pin('nobody@pharmaxis.shop', '482915') as r"))[0]).toMatchObject({ r: { ok: false, code: "invalid" } });
  });

  it("locks after 5 wrong PINs, and a PIN reset unlocks", async () => {
    const local = uniq();
    const user = await systemUser(local);
    await rpc(ph.owner, "provision_staff_account", ph.orgId, user, "Lock Test", [ph.roles.cashier], null, PIN);
    const email = `${local}@pharmaxis.shop`;
    for (let i = 1; i <= 4; i++) expect(await verify(email, "999990")).toMatchObject({ ok: false, code: "invalid", remaining: 5 - i });
    expect((await verify(email, "999990")).code).toBe("locked");
    expect((await verify(email, PIN)).code).toBe("locked"); // even the right PIN, while locked
    const audits = await admin<{ action: string }>("select action from public.audit_events where entity_id = $1 order by id", [user]);
    expect(audits.filter((a) => a.action === "staff.pin_failed")).toHaveLength(4);
    expect(audits.some((a) => a.action === "staff.pin_locked")).toBe(true);
    await expectError(rpc(other.owner, "reset_staff_pin", ph.orgId, user, "735184"), /permission_denied/);
    await rpc(ph.owner, "reset_staff_pin", ph.orgId, user, "735184");
    expect((await verify(email, PIN)).code).toBe("invalid");
    expect((await verify(email, "735184")).ok).toBe(true);
  });

  it("refuses suspended staff and keeps PIN hashes away from clients", async () => {
    const local = uniq();
    const user = await systemUser(local);
    await rpc(ph.owner, "provision_staff_account", ph.orgId, user, "Suspend Test", [ph.roles.cashier], null, PIN);
    await rpc(ph.owner, "set_member_status", ph.orgId, user, "suspended");
    expect((await verify(`${local}@pharmaxis.shop`, PIN)).code).toBe("suspended");
    await expectError(rpc(ph.owner, "verify_staff_pin", `${local}@pharmaxis.shop`, PIN), /permission denied/);
    await expectError(rpcRows(ph.owner, "list_staff_logins", ph.orgId).then(() => admin("select 1")).then(() =>
      // direct table access as an authenticated user is refused
      import("./helpers").then((h) => h.select(ph.owner, "select pin_hash from public.staff_credentials"))), /permission denied/);
  });
});
