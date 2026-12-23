import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, expectError, pool, rpc, select, setupPharmacy } from "./helpers";

type Msg = { id: string; status: string; phone: string; parts: number; error: string | null };
type Row = { id: string; status: string; error: string | null; not_before: string; attempts: number; provider_message_id: string | null };

let platformAdmin: string;
const first = <T>(rows: T[]): T => rows[0] as T;
let n = 0;
// A fresh Ugandan number per test, so earlier messages and opt-outs do not interfere.
const phone = () => `07${String(70000000 + Date.now() % 10000000 + ++n).padStart(8, "0")}`;
const e164 = (local: string) => `+256${local.slice(1)}`;

async function queue(org: string | null, kind: string, to: string, body = "PharmAxis: hello", dedupe: string | null = null) {
  const r = first(await admin<{ id: string }>("select app.queue_sms($1, $2, $3, $4, 'platform', $5) id", [org, kind, to, body, dedupe]));
  return first(await admin<Row>("select id, status, error, not_before, attempts, provider_message_id from public.sms_messages where id = $1", [r.id]));
}
const claim = () => admin<{ id: string; phone: string; attempts: number }>("select * from public.sms_claim_batch(200)");
const recordSend = (id: string, ok: boolean, providerId: string | null, error: string | null = null, retry = false) =>
  admin<{ s: string }>("select public.sms_record_send($1, $2, $3, 'Success', 'UGX 25', $4, $5) s", [id, ok, providerId, error, retry]).then((r) => first(r).s);
const inbound = (from: string, text: string, source = "reply") =>
  admin<{ s: string }>("select public.sms_record_inbound($1, $2, null, $3) s", [from, text, source]).then((r) => first(r).s);

beforeAll(async () => {
  platformAdmin = await createUser("sms-platform");
  await admin("insert into public.platform_staff (user_id, role) values ($1, 'admin')", [platformAdmin]);
  // Quiet hours off unless a test turns them on, so results do not depend on the time of day.
  await admin("update public.platform_settings set sms_quiet_start = '00:00', sms_quiet_end = '00:00'");
  // Leave nothing queued by earlier runs for the claim tests.
  await admin("update public.sms_messages set status = 'expired' where status in ('queued', 'sending')");
});

afterAll(async () => {
  await admin("update public.platform_settings set sms_quiet_start = '21:00', sms_quiet_end = '07:00', sms_daily_cap = 300");
  await pool.end();
});

describe("SMS outbox (step 1)", () => {
  it("a platform admin can queue a test SMS; others cannot", async () => {
    const to = phone();
    const m = await rpc<Msg>(platformAdmin, "platform_send_test_sms", to, null);
    expect(m).toMatchObject({ status: "queued", phone: e164(to), parts: 1, error: null });
    const ph = await setupPharmacy("SMS Owner");
    await expectError(rpc(ph.owner, "platform_send_test_sms", to, null), /permission_denied/);
    await expectError(rpc(platformAdmin, "platform_send_test_sms", "12ab", null), /invalid_phone/);
  });

  it("app users cannot read the outbox or call the sender functions", async () => {
    const ph = await setupPharmacy("SMS Reader");
    await expectError(select(ph.owner, "select * from public.sms_messages"), /permission denied/);
    await expectError(select(ph.owner, "select * from public.sms_opt_outs"), /permission denied/);
    await expectError(select(ph.owner, "select * from public.sms_claim_batch(1)"), /permission denied/);
    await expectError(select(ph.owner, "select public.sms_record_inbound('+256772000000', 'STOP')"), /permission denied/);
    await expectError(select(ph.owner, "select public.verify_sms_token('cron', repeat('a', 64))"), /permission denied/);
    await expectError(select(ph.owner, "select app.queue_sms(null, 'test', '0772000000', 'x')"), /permission denied/);
    await expectError(select(null, "select public.platform_send_test_sms('0772000000')"), /permission denied/);
  });

  it("counts SMS parts and records an unreadable number as skipped", async () => {
    expect((await queue(null, "test", phone(), "a".repeat(161))).status).toBe("queued");
    const p = first(await admin<{ parts: number }>("select parts from public.sms_messages order by created_at desc limit 1"));
    expect(p.parts).toBe(2);
    expect(await queue(null, "test", "not a number")).toMatchObject({ status: "skipped", error: "invalid_phone" });
  });

  it("the same dedupe key is queued once", async () => {
    const key = `test:${Date.now()}`;
    const a = await queue(null, "trial_ending", phone(), "PharmAxis: one", key);
    const b = await queue(null, "trial_ending", phone(), "PharmAxis: two", key);
    expect(b.id).toBe(a.id);
  });

  it("holds messages during quiet hours, except test messages and login codes", async () => {
    await admin("update public.platform_settings set sms_quiet_start = '00:00', sms_quiet_end = '23:59:59'");
    try {
      const held = await queue(null, "trial_ending", phone());
      expect(held.status).toBe("queued");
      expect(new Date(held.not_before).getTime()).toBeGreaterThan(Date.now() + 1000);
      expect(new Date((await queue(null, "test", phone())).not_before).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
      expect(new Date((await queue(null, "login_code", phone())).not_before).getTime()).toBeLessThanOrEqual(Date.now() + 1000);
    } finally {
      await admin("update public.platform_settings set sms_quiet_start = '00:00', sms_quiet_end = '00:00'");
    }
  });

  it("stops at the daily cap per pharmacy", async () => {
    const ph = await setupPharmacy("SMS Cap");
    await admin("update public.platform_settings set sms_daily_cap = 2");
    try {
      expect((await queue(ph.orgId, "renewal_reminder", phone())).status).toBe("queued");
      expect((await queue(ph.orgId, "renewal_reminder", phone())).status).toBe("queued");
      expect(await queue(ph.orgId, "renewal_reminder", phone())).toMatchObject({ status: "skipped", error: "daily_cap" });
      expect((await queue(null, "test", phone())).status).toBe("queued"); // PharmAxis's own messages are not capped
    } finally {
      await admin("update public.platform_settings set sms_daily_cap = 300");
    }
  });

  it("messages billed to a pharmacy wait as no_credit until SMS credit exists (step 3)", async () => {
    const ph = await setupPharmacy("SMS Credit");
    const r = first(await admin<{ id: string }>("select app.queue_sms($1, 'stock_alert', $2, 'x', 'org') id", [ph.orgId, phone()]));
    expect(first(await admin<{ status: string }>("select status from public.sms_messages where id = $1", [r.id])).status).toBe("no_credit");
  });

  it("works for a read-only pharmacy (access messages go out exactly then)", async () => {
    const ph = await setupPharmacy("SMS Suspended");
    await admin("update public.organisations set access_status = 'suspended', suspended_from = 'trial' where id = $1", [ph.orgId]);
    expect((await queue(ph.orgId, "on_hold", phone())).status).toBe("queued");
  });

  it("sends, retries and records delivery", async () => {
    const ok = await queue(null, "test", phone());
    const flaky = await queue(null, "test", phone());
    const claimed = await claim();
    expect(claimed.map((c) => c.id)).toEqual(expect.arrayContaining([ok.id, flaky.id]));
    expect(await claim()).toEqual([]); // claimed messages are not handed out twice

    const providerId = `ATX_${Date.now()}`;
    expect(await recordSend(ok.id, true, providerId)).toBe("sent");
    expect(await recordSend(ok.id, true, providerId)).toBe("sent"); // a second report changes nothing
    const deliver = (status: string, reason: string | null = null) =>
      admin<{ s: string }>("select public.sms_record_delivery($1, $2, $3) s", [providerId, status, reason]).then((r) => first(r).s);
    expect(await deliver("Buffered")).toBe("sent");
    expect(await deliver("Success")).toBe("delivered");
    expect(await deliver("Failed", "AbsentSubscriber")).toBe("delivered"); // never backwards
    expect(await admin("select 1 from public.sms_messages where id = $1 and delivered_at is not null", [ok.id])).toHaveLength(1);
    expect(first(await admin<{ s: string }>("select public.sms_record_delivery('nope', 'Success') s")).s).toBe("unknown");

    // Temporary failure: back in the queue with a back-off, then failed after 3 attempts.
    expect(await recordSend(flaky.id, false, null, "405 InsufficientBalance", true)).toBe("queued");
    for (let attempt = 2; attempt <= 3; attempt++) {
      await admin("update public.sms_messages set not_before = now() where id = $1", [flaky.id]);
      expect((await claim()).map((c) => c.id)).toContain(flaky.id);
      expect(await recordSend(flaky.id, false, null, "405 InsufficientBalance", true)).toBe(attempt < 3 ? "queued" : "failed");
    }
  });

  it("reads EgoSMS delivery words and records the provider as egosms", async () => {
    const m = await queue(null, "test", phone());
    expect(first(await admin<{ provider: string }>("select provider from public.sms_messages where id = $1", [m.id])).provider).toBe("egosms");
    await claim();
    const providerId = `EGO_${Date.now()}`;
    await recordSend(m.id, true, providerId);
    const deliver = (status: string) =>
      admin<{ s: string }>("select public.sms_record_delivery($1, $2) s", [providerId, status]).then((r) => first(r).s);
    expect(await deliver("Pending")).toBe("sent");
    expect(await deliver("Undelivered")).toBe("failed");
    expect(await deliver("Success")).toBe("delivered"); // a late success still counts
  });

  it("drops messages not sent within 2 days and recovers a stuck send", async () => {
    const old = await queue(null, "trial_ending", phone());
    await admin("update public.sms_messages set created_at = now() - interval '3 days' where id = $1", [old.id]);
    const stuck = await queue(null, "test", phone());
    await claim();
    await admin("update public.sms_messages set claimed_at = now() - interval '11 minutes' where id = $1", [stuck.id]);
    const again = await claim();
    expect(again.map((c) => c.id)).toContain(stuck.id);
    expect(first(await admin<{ status: string }>("select status from public.sms_messages where id = $1", [old.id])).status).toBe("expired");
  });

  it("STOP opts a number out of the pharmacy that texted it; START opts it back in", async () => {
    const a = await setupPharmacy("SMS Stop A");
    const b = await setupPharmacy("SMS Stop B");
    const to = phone();
    const first = await queue(a.orgId, "renewal_reminder", to);
    await claim();
    await recordSend(first.id, true, `ATX_stop_${Date.now()}`);

    expect(await inbound(e164(to), "stop please")).toBe("stop");
    expect((await queue(a.orgId, "renewal_reminder", to)).status).toBe("opted_out");
    expect((await queue(b.orgId, "renewal_reminder", to)).status).toBe("queued"); // other pharmacies unaffected
    expect((await queue(a.orgId, "login_code", to)).status).toBe("queued");       // login codes always go
    expect(await inbound(e164(to), "Thanks!")).toBe("ignored");
    expect(await inbound(e164(to), "START")).toBe("start");
    expect((await queue(a.orgId, "renewal_reminder", to)).status).toBe("queued");
    await expectError(admin("delete from public.sms_opt_outs where phone = $1", [e164(to)]), /append_only|immutable|not allowed/i);
  });

  it("the provider's own opt-out covers every pharmacy", async () => {
    const ph = await setupPharmacy("SMS Provider Optout");
    const to = phone();
    expect(await inbound(to, "", "provider")).toBe("stop");
    expect((await queue(ph.orgId, "renewal_reminder", to)).status).toBe("opted_out");
    expect((await queue(null, "test", to)).status).toBe("opted_out");
  });

  it("a number whose last 3 messages failed is skipped", async () => {
    const to = phone();
    for (let i = 0; i < 3; i++) {
      const m = await queue(null, "test", to);
      await claim();
      await recordSend(m.id, false, null, "403 InvalidPhoneNumber", false);
    }
    expect(await queue(null, "test", to)).toMatchObject({ status: "skipped", error: "number_failing" });
  });

  it("scheduler and webhook tokens come from Vault", async () => {
    const t = first(await admin<{ token: string }>("select decrypted_secret token from vault.decrypted_secrets where name = 'sms_cron_token'"));
    expect(t.token).toHaveLength(64);
    const check = (kind: string, token: string) =>
      admin<{ ok: boolean }>("select public.verify_sms_token($1, $2) ok", [kind, token]).then((r) => first(r).ok);
    expect(await check("cron", t.token)).toBe(true);
    expect(await check("webhook", t.token)).toBe(false);
    expect(await check("cron", "short")).toBe(false);
    expect(await check("other", t.token)).toBe(false);
  });
});
