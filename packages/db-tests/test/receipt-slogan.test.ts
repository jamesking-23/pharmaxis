import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, asUser, expectError, pool, rpc, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let cashier: string;

beforeAll(async () => {
  ph = await setupPharmacy("Slogan Pharmacy");
  cashier = await addMember(ph, "cashier", ph.branchId);
});

afterAll(async () => {
  await pool.end();
});

const setSlogan = (user: string, slogan: string | null) =>
  asUser(user, (c) => c.query("update public.organisation_settings set receipt_slogan = $2 where org_id = $1 returning receipt_slogan", [ph.orgId, slogan]));

describe("Receipt slogan", () => {
  it("the owner sets it and every terminal receives it in the POS snapshot", async () => {
    const r = await setSlogan(ph.owner, "Your health, our priority");
    expect(r.rowCount).toBe(1);
    const snap = await rpc<{ settings: { receipt_slogan: string | null } }>(cashier, "get_pos_snapshot", ph.branchId);
    expect(snap.settings.receipt_slogan).toBe("Your health, our priority");
  });

  it("is limited to 120 characters", async () => {
    await expectError(setSlogan(ph.owner, "x".repeat(121)), /receipt_slogan|check/i);
  });

  it("a cashier cannot change it", async () => {
    const r = await setSlogan(cashier, "Changed by cashier").catch((e: Error) => e);
    if (!(r instanceof Error)) expect(r.rowCount).toBe(0);
    const snap = await rpc<{ settings: { receipt_slogan: string | null } }>(cashier, "get_pos_snapshot", ph.branchId);
    expect(snap.settings.receipt_slogan).toBe("Your health, our priority");
  });
});
