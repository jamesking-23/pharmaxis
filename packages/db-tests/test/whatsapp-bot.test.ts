import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMember, addStock, admin, asUser, createProduct, expectError, pool, randomUUID, rpc, rpcRows, setupPharmacy, type Pharmacy } from "./helpers";

let ph: Pharmacy;
let other: Pharmacy;
let token: string;
const suffix = String(Date.now()).slice(-8);
const phone = `+2567${suffix}`;
const unknownPhone = `+2567${String(Number(suffix) + 7).padStart(8, "0").slice(-8)}`;
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/** Calls a bot function the way the webhook does: as anon, with the bot token. */
const bot = <T>(fn: string, ...args: unknown[]) =>
  asUser(null, async (c) => {
    const params = args.map((_, i) => `$${i + 1}`).join(", ");
    return (await c.query(`select public.${fn}(${params}) as result`, args)).rows[0].result as T;
  });

beforeAll(async () => {
  ph = await setupPharmacy("WA Pharmacy");
  other = await setupPharmacy("WA Second");
  const [t] = await admin<{ s: string }>("select decrypted_secret s from vault.decrypted_secrets where name = 'whatsapp_bot_token'");
  token = t!.s;
  const amox = await createProduct(ph.owner, ph.orgId, { sku: `WA-${suffix}`, name: "WA Amoxicillin 250mg", price: 500, reorderLevel: 50 });
  await addStock(ph.owner, ph.branchId, [{ product_id: amox, batch_number: "WA-1", expiry_date: inDays(10), qty: 5, unit_cost: 100 }]);
});
afterAll(async () => {
  await pool.end();
});

describe("registering numbers", () => {
  it("normalises local numbers and requires opt-in", async () => {
    await expectError(rpc(ph.owner, "save_whatsapp_number", ph.orgId, "12", null, true), /invalid_phone/);
    await expectError(rpc(ph.owner, "save_whatsapp_number", ph.orgId, phone, null, false), /opt_in_required/);
    await rpc(ph.owner, "save_whatsapp_number", ph.orgId, `0${phone.slice(4)}`, "Owner", true);
    const rows = await rpcRows<{ phone_e164: string; welcome_sent_at: string | null }>(ph.owner, "whatsapp_welcome_targets", ph.orgId);
    expect(rows.map((r) => r.phone_e164)).toEqual([phone]);
    expect(rows[0]!.welcome_sent_at).toBeNull();
  });

  it("is limited to people who manage settings", async () => {
    const cashier = await addMember(ph, "cashier", ph.branchId);
    await expectError(rpc(cashier, "save_whatsapp_number", ph.orgId, phone, null, true), /permission/);
    await expectError(rpcRows(other.owner, "whatsapp_welcome_targets", ph.orgId), /permission/);
    await expectError(
      asUser(ph.owner, (c) => c.query("insert into public.organisation_whatsapp_numbers (org_id, phone_e164, status) values ($1, '+256700999999', 'active')", [ph.orgId])),
      /permission/,
    );
  });
});

describe("bot functions", () => {
  it("refuse to run without the bot token", async () => {
    await expectError(bot("whatsapp_resolve", "wrong-token", phone), /permission_denied/);
    await expectError(bot("whatsapp_claim_message", "", randomUUID(), phone), /permission_denied/);
    await expectError(bot("whatsapp_report", "x".repeat(64), phone, ph.orgId, "LOW_STOCK"), /permission_denied/);
  });

  it("deduplicate retried deliveries", async () => {
    const id = `wamid.${randomUUID()}`;
    expect(await bot<boolean>("whatsapp_claim_message", token, id, phone)).toBe(true);
    expect(await bot<boolean>("whatsapp_claim_message", token, id, phone)).toBe(false);
  });

  it("know nothing about unregistered numbers", async () => {
    const r = await bot<{ orgs: unknown[]; current: string | null }>("whatsapp_resolve", token, unknownPhone);
    expect(r.orgs).toEqual([]);
    expect(r.current).toBeNull();
    await expectError(bot("whatsapp_report", token, unknownPhone, ph.orgId, "LOW_STOCK"), /permission_denied/);
  });

  it("answer stock questions for the registered pharmacy only, without cost prices", async () => {
    const r = await bot<{ orgs: { id: string }[]; current: string }>("whatsapp_resolve", token, phone);
    expect(r.orgs.map((o) => o.id)).toEqual([ph.orgId]);
    expect(r.current).toBe(ph.orgId);
    const low = await bot<{ total: number; rows: { name: string }[] }>("whatsapp_report", token, phone, ph.orgId, "LOW_STOCK");
    expect(low.rows.map((x) => x.name)).toContain("WA Amoxicillin 250mg");
    const exp = await bot<{ rows: { name: string }[] }>("whatsapp_report", token, phone, ph.orgId, "EXPIRING_SOON");
    expect(exp.rows.map((x) => x.name)).toContain("WA Amoxicillin 250mg");
    expect(JSON.stringify(exp)).not.toMatch(/unit_cost/);
    await expectError(bot("whatsapp_report", token, phone, other.orgId, "LOW_STOCK"), /permission_denied/);
    await expectError(bot("whatsapp_report", token, phone, ph.orgId, "NOT_A_REPORT"), /invalid_report/);
    expect(await bot<boolean>("whatsapp_select_org", token, phone, other.orgId)).toBe(false);
  });

  it("let a number registered with two pharmacies switch between them", async () => {
    await rpc(other.owner, "save_whatsapp_number", other.orgId, phone, null, true);
    const r = await bot<{ orgs: { id: string }[] }>("whatsapp_resolve", token, phone);
    expect(r.orgs.map((o) => o.id).sort()).toEqual([ph.orgId, other.orgId].sort());
    expect(await bot<boolean>("whatsapp_select_org", token, phone, other.orgId)).toBe(true);
    expect((await bot<{ current: string }>("whatsapp_resolve", token, phone)).current).toBe(other.orgId);
  });

  it("stop answering a removed number", async () => {
    const [n] = await admin<{ id: string }>("select id from public.organisation_whatsapp_numbers where org_id = $1 and phone_e164 = $2", [other.orgId, phone]);
    await rpc(other.owner, "remove_whatsapp_number", other.orgId, n!.id);
    const r = await bot<{ orgs: { id: string }[]; current: string }>("whatsapp_resolve", token, phone);
    expect(r.orgs.map((o) => o.id)).toEqual([ph.orgId]);
    expect(r.current).toBe(ph.orgId);
  });
});
