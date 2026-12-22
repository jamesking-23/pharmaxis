import { describe, expect, it } from "vitest";
import { parseCallback, parseSendResponse, sendSms, smsEndpoint } from "../../../supabase/functions/_shared/sms-provider";

const reply = (statusCode: number, status: string, extra: Record<string, string> = {}) => ({
  SMSMessageData: { Message: "Sent to 1/1", Recipients: [{ statusCode, number: "+256772123456", status, cost: "UGX 25.0000", messageId: "ATXid_1", ...extra }] },
});

describe("SMS provider adapter (Africa's Talking)", () => {
  it("uses the sandbox host for the sandbox username only", () => {
    expect(smsEndpoint("sandbox")).toBe("https://api.sandbox.africastalking.com/version1/messaging");
    expect(smsEndpoint("Sandbox")).toContain("api.sandbox.");
    expect(smsEndpoint("pharmaxis")).toBe("https://api.africastalking.com/version1/messaging");
  });

  it("accepts processed, sent and queued recipients", () => {
    for (const code of [100, 101, 102]) {
      expect(parseSendResponse(201, reply(code, "Success"))).toEqual({
        ok: true, providerMessageId: "ATXid_1", providerStatus: "Success", cost: "UGX 25.0000", error: null, retry: false,
      });
    }
  });

  it("retries temporary failures and gives up on permanent ones", () => {
    expect(parseSendResponse(201, reply(405, "InsufficientBalance"))).toMatchObject({ ok: false, retry: true, error: "405 InsufficientBalance" });
    expect(parseSendResponse(201, reply(403, "InvalidPhoneNumber"))).toMatchObject({ ok: false, retry: false });
    expect(parseSendResponse(201, reply(406, "UserInBlacklist", { messageId: "None" }))).toMatchObject({ ok: false, retry: false, providerMessageId: null });
    expect(parseSendResponse(503, null, "busy")).toMatchObject({ ok: false, retry: true });
    expect(parseSendResponse(401, null, "The supplied authentication is invalid")).toMatchObject({ ok: false, retry: false });
    expect(parseSendResponse(400, null, "Invalid username")).toMatchObject({ ok: false, retry: false, error: "HTTP 400: Invalid username" });
  });

  it("posts form fields with the apiKey header and treats a network error as temporary", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify(reply(101, "Success")), { status: 201 });
    }) as unknown as typeof fetch;
    const r = await sendSms({ username: "sandbox", apiKey: "k", senderId: "PHARMAXIS" }, "+256772123456", "Hello", fake);
    expect(r.ok).toBe(true);
    expect(seen!.url).toContain("sandbox");
    expect((seen!.init.headers as Record<string, string>).apiKey).toBe("k");
    const body = new URLSearchParams(String(seen!.init.body)) as unknown as Iterable<[string, string]>;
    expect(Object.fromEntries(body)).toEqual({ username: "sandbox", to: "+256772123456", message: "Hello", from: "PHARMAXIS" });

    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await sendSms({ username: "sandbox", apiKey: "k" }, "+256772123456", "Hi", down)).toMatchObject({ ok: false, retry: true });
  });

  it("reads delivery reports, replies and opt-outs", () => {
    expect(parseCallback({ id: "ATXid_1", status: "Failed", phoneNumber: "+256772123456", failureReason: "AbsentSubscriber" }, "delivery"))
      .toEqual({ type: "delivery", providerMessageId: "ATXid_1", status: "Failed", failureReason: "AbsentSubscriber" });
    expect(parseCallback({ id: "ATXid_1", status: "Success", phoneNumber: "+256772123456" }))
      .toMatchObject({ type: "delivery", failureReason: null });
    expect(parseCallback({ from: "+256772123456", to: "12345", text: "STOP", id: "in_1" }))
      .toEqual({ type: "inbound", from: "+256772123456", text: "STOP", providerMessageId: "in_1" });
    expect(parseCallback({ phoneNumber: "+256772123456", senderId: "PHARMAXIS" }, "optout")).toEqual({ type: "optout", phone: "+256772123456" });
    expect(parseCallback({ foo: "bar" })).toEqual({ type: "unknown" });
  });
});
