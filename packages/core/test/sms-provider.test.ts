import { describe, expect, it } from "vitest";
import { parseCallback, parseSendResponse, providerNumber, sendSms, smsEndpoint } from "../../../supabase/functions/_shared/sms-provider";

describe("SMS provider adapter (EgoSMS)", () => {
  it("uses the sandbox unless live is set, and drops the + from numbers", () => {
    expect(smsEndpoint()).toBe("https://comms-test.pahappa.net/api/v1/json/");
    expect(smsEndpoint(true)).toBe("https://comms.egosms.co/api/v1/json/");
    expect(providerNumber("+256772123456")).toBe("256772123456");
  });

  it("reads a successful send", () => {
    expect(parseSendResponse(200, { Status: "OK", Cost: 35, MsgFollowUpUniqueCode: "8efd86fb" })).toEqual({
      ok: true, providerMessageId: "8efd86fb", providerStatus: "OK", cost: "UGX 35", error: null, retry: false,
    });
  });

  it("does not repeat a refused send, except for an empty balance; retries transport failures", () => {
    expect(parseSendResponse(200, { Status: "Failed", Message: "Wrong Username or Password." }))
      .toMatchObject({ ok: false, retry: false, error: "Wrong Username or Password.", providerStatus: "Failed" });
    expect(parseSendResponse(200, { Status: "Failed", Message: "Insufficient balance" })).toMatchObject({ ok: false, retry: true });
    expect(parseSendResponse(502, null, "Bad gateway")).toMatchObject({ ok: false, retry: true });
    expect(parseSendResponse(200, null, "<html>")).toMatchObject({ ok: false, retry: false });
  });

  it("posts the documented JSON body and treats a network error as temporary", async () => {
    let seen: { url: string; init: RequestInit } | null = null;
    const fake = (async (url: string, init: RequestInit) => {
      seen = { url, init };
      return new Response(JSON.stringify({ Status: "OK", Cost: 35, MsgFollowUpUniqueCode: "abc" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await sendSms({ username: "u", password: "p", senderId: "PHARMAXIS" }, "+256772123456", "Hello", fake);
    expect(r.ok).toBe(true);
    expect(seen!.url).toContain("comms-test.pahappa.net");
    expect(JSON.parse(String(seen!.init.body))).toEqual({
      method: "SendSms",
      userdata: { username: "u", password: "p" },
      msgdata: [{ number: "256772123456", message: "Hello", senderid: "PHARMAXIS", priority: 1 }],
    });
    const plain = await sendSms({ username: "u", password: "p" }, "+256772123456", "Hi", fake);
    expect(plain.ok).toBe(true);
    expect(JSON.parse(String(seen!.init.body)).msgdata[0]).not.toHaveProperty("senderid");

    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await sendSms({ username: "u", password: "p" }, "+256772123456", "Hi", down)).toMatchObject({ ok: false, retry: true });
  });

  it("reads delivery reports", () => {
    expect(parseCallback({ MsgFollowUpUniqueCode: "0800fc", number: "256759001234", Status: "Success", deliveryDate: "2026-08-05T08:58:23.679Z" }))
      .toEqual({ type: "delivery", providerMessageId: "0800fc", status: "Success", failureReason: null });
    expect(parseCallback({ MsgFollowUpUniqueCode: "0800fc", Status: "Failed" })).toMatchObject({ type: "delivery", failureReason: "Failed" });
    expect(parseCallback({ foo: "bar" })).toEqual({ type: "unknown" });
  });
});
