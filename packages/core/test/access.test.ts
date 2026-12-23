import { describe, expect, it } from "vitest";
import { accessBanner, accessDaysLeft, parseDbError, type OrgAccess } from "../src";

const now = new Date("2027-01-10T09:00:00Z");
const base: OrgAccess = {
  access_status: "trial",
  state: "trial",
  trial_ends_at: null,
  paid_until: null,
  ends_at: null,
  lifetime: false,
  can_write: true,
  suspended_reason: null,
  payment_instructions: null,
};
const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000).toISOString();

describe("pharmacy access banner", () => {
  it("always marks a trial, quietly until its last week; nothing for lifetime or early paid access", () => {
    expect(accessBanner({ ...base, ends_at: inDays(10), payment_instructions: "MTN 0770" }, "Africa/Kampala", now)).toEqual({
      tone: "info", blocked: false, payment: null, compact: true, title: "Free trial: 10 days left", body: "Your free trial ends on 20 Jan 2027.",
    });
    expect(accessBanner({ ...base, access_status: "active", state: "active", ends_at: inDays(30) }, "Africa/Kampala", now)).toBeNull();
    expect(accessBanner({ ...base, access_status: "active", state: "active", lifetime: true }, "Africa/Kampala", now)).toBeNull();
    expect(accessBanner(null)).toBeNull();
  });

  it("counts down the last 7 days of a trial", () => {
    const b = accessBanner({ ...base, ends_at: inDays(3), payment_instructions: "MTN 0770" }, "Africa/Kampala", now)!;
    expect(b).toMatchObject({ tone: "info", blocked: false, title: "Free trial: 3 days left", payment: "MTN 0770" });
    expect(accessBanner({ ...base, ends_at: inDays(0.1) }, "Africa/Kampala", now)!.title).toBe("Free trial: 1 day left");
  });

  it("reminds an active pharmacy before its paid period ends", () => {
    const b = accessBanner({ ...base, access_status: "active", state: "active", ends_at: "2027-01-15T21:00:00Z" }, "Africa/Kampala", now)!;
    expect(b.title).toBe("Subscription ends on 16 Jan 2027");
    expect(b.tone).toBe("warning");
  });

  it("blocks after the end, and explains a hold without payment details", () => {
    expect(accessBanner({ ...base, state: "pending_payment", can_write: false }, "Africa/Kampala", now)).toMatchObject({
      blocked: true,
      title: "Your free trial has ended",
    });
    expect(accessBanner({ ...base, access_status: "active", state: "pending_payment", can_write: false }, "Africa/Kampala", now)!.title).toBe(
      "Your subscription has ended",
    );
    const held = accessBanner({ ...base, access_status: "suspended", state: "suspended", payment_instructions: "MTN" }, "Africa/Kampala", now)!;
    expect(held).toMatchObject({ blocked: true, payment: null, title: "This account is on hold" });
  });

  it("rounds days up and maps the database errors", () => {
    expect(accessDaysLeft(inDays(2.2), now)).toBe(3);
    expect(accessDaysLeft(inDays(-1), now)).toBe(0);
    expect(parseDbError({ message: "account_inactive" }).message).toMatch(/subscription has ended/);
    expect(parseDbError({ message: "account_suspended" }).message).toMatch(/on hold/);
  });
});
