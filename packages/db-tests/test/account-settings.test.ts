import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, asUser, pool, randomUUID, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
let cashier: string;

beforeAll(async () => {
  ph = await setupPharmacy("Rename Pharmacy");
  other = await setupPharmacy("Someone Else's Pharmacy");
  cashier = await addMember(ph, "cashier", ph.branchId);
});

afterAll(async () => {
  await pool.end();
});

describe("Account and pharmacy settings", () => {
  it("a confirmed sign-in email change updates the profile email", async () => {
    const next = `changed-${randomUUID().slice(0, 8)}@example.test`;
    await admin("update auth.users set email = $2 where id = $1", [ph.owner, next]);
    const [p] = await admin<{ email: string }>("select email from public.profiles where id = $1", [ph.owner]);
    expect(p!.email).toBe(next);
  });

  it("the owner renames and edits the pharmacy; a cashier and other pharmacies cannot", async () => {
    const r = await asUser(ph.owner, (c) => c.query("update public.organisations set name = 'Renamed Pharmacy', address = 'Plot 1, Kampala' where id = $1 returning name, address", [ph.orgId]));
    expect(r.rows[0]).toEqual({ name: "Renamed Pharmacy", address: "Plot 1, Kampala" });
    const byCashier = await asUser(cashier, (c) => c.query("update public.organisations set name = 'Hijacked' where id = $1", [ph.orgId]));
    expect(byCashier.rowCount).toBe(0);
    const elsewhere = await asUser(ph.owner, (c) => c.query("update public.organisations set name = 'Hijacked' where id = $1", [other.orgId]));
    expect(elsewhere.rowCount).toBe(0);
  });
});
