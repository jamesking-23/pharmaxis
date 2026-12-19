import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, assertJournalBalanced, expectError, pool, rpc, rpcRows, setupPharmacy, type Pharmacy } from "./helpers";

type Device = { id: string; code: string; name: string; status: string; branch_id: string };

let ph: Pharmacy;
let cashier: string;

beforeAll(async () => {
  ph = await setupPharmacy("Auto Session Pharmacy");
  cashier = await addMember(ph, "cashier", ph.branchId);
});

afterAll(async () => {
  await assertJournalBalanced(ph.orgId);
  await pool.end();
});

describe("Retired cash sessions", () => {
  it("ensure_cash_session no longer opens a session (older apps still call it)", async () => {
    expect(await rpc(cashier, "ensure_cash_session", ph.branchId, null)).toBeNull();
    const rows = await admin<{ n: string }>("select count(*)::text as n from public.cash_sessions where opened_by = $1", [cashier]);
    expect(rows[0]!.n).toBe("0");
  });
});

describe("Automatic terminal registration", () => {
  it("a cashier registers the terminal without device-management permission, and keeps the same one", async () => {
    const d = (await rpcRows<Device>(cashier, "ensure_pos_device", ph.branchId, "pwa", "Chrome on Windows", "test-agent", null))[0]!;
    expect(d.status).toBe("active");
    expect(d.name).toBe("Chrome on Windows");
    expect(d.code).toMatch(/^D\d{2,}$/);
    const same = (await rpcRows<Device>(cashier, "ensure_pos_device", ph.branchId, "pwa", "Chrome on Windows", "test-agent", d.id))[0]!;
    expect(same.id).toBe(d.id);
  });

  it("a revoked terminal does not register itself again", async () => {
    const d = (await rpcRows<Device>(cashier, "ensure_pos_device", ph.branchId, "android", null, null, null))[0]!;
    expect(d.name).toMatch(/^Terminal \d+$/);
    await rpc(ph.owner, "revoke_device", d.id);
    await expectError(rpc(cashier, "ensure_pos_device", ph.branchId, "android", null, null, d.id), /device_revoked/);
  });

  it("is refused for people outside the pharmacy", async () => {
    const other = await setupPharmacy("Other Pharmacy");
    await expectError(rpc(other.owner, "ensure_pos_device", ph.branchId, "pwa", null, null, null), /permission|denied|access/i);
  });
});
