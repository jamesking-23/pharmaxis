import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, admin, assertJournalBalanced, expectError, pool, rpc, rpcRows, setupPharmacy, type Pharmacy } from "./helpers";

type Session = { id: string; session_number: string; opening_float: number; auto_opened: boolean; opened_now: boolean };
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

describe("Automatic cash sessions", () => {
  it("opens one session for the cashier and returns the same one afterwards", async () => {
    const first = await rpc<Session>(cashier, "ensure_cash_session", ph.branchId, null);
    expect(first.opened_now).toBe(true);
    expect(first.auto_opened).toBe(true);
    expect(Number(first.opening_float)).toBe(0);
    const again = await rpc<Session>(cashier, "ensure_cash_session", ph.branchId, null);
    expect(again.id).toBe(first.id);
    expect(again.opened_now).toBe(false);
    const audit = await admin<{ n: string }>("select count(*)::text as n from public.audit_events where entity_id = $1 and action = 'cash_session.auto_opened'", [first.id]);
    expect(audit[0]!.n).toBe("1");
  });

  it("lets the cashier correct the float of their own open session, and nobody else", async () => {
    const s = await rpc<Session>(cashier, "ensure_cash_session", ph.branchId, null);
    await rpc(cashier, "set_cash_session_float", s.id, 50000);
    const row = await admin<{ opening_float: string }>("select opening_float from public.cash_sessions where id = $1", [s.id]);
    expect(Number(row[0]!.opening_float)).toBe(50000);
    await expectError(rpc(ph.owner, "set_cash_session_float", s.id, 1), /only the cashier/);
    await expectError(rpc(cashier, "set_cash_session_float", s.id, -5), /invalid_amount/);
    await rpc(cashier, "close_cash_session", s.id, 50000, null);
    await expectError(rpc(cashier, "set_cash_session_float", s.id, 10), /cash_session_closed/);
    const next = await rpc<Session>(cashier, "ensure_cash_session", ph.branchId, null);
    expect(next.id).not.toBe(s.id);
    expect(next.opened_now).toBe(true);
  });

  it("returns nothing for someone who may not run a cash session", async () => {
    const accountant = await addMember(ph, "accountant", ph.branchId);
    expect(await rpc(accountant, "ensure_cash_session", ph.branchId, null)).toBeNull();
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
