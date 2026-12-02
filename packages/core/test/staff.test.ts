import { describe, expect, it } from "vitest";
import { loginNameError, normaliseLoginName, parseDbError, pinError, staffLoginMessage, suggestLoginName, toStaffEmail } from "../src";

describe("staff system logins", () => {
  it("suggests the first name as the login", () => {
    expect(suggestLoginName("Tracy Namutebi")).toBe("tracy");
    expect(suggestLoginName("  Émile  Okello ")).toBe("emile");
    expect(normaliseLoginName("Tracy.N@anything.com")).toBe("tracy.n");
  });
  it("validates login names like the database", () => {
    expect(loginNameError("tracy")).toBeNull();
    expect(loginNameError("t")).not.toBeNull();
    expect(loginNameError("1tracy")).not.toBeNull();
    expect(loginNameError("tra..cy")).not.toBeNull();
    expect(loginNameError("tracy-")).not.toBeNull();
  });
  it("accepts the short name or the full address, but only on the staff domain", () => {
    expect(toStaffEmail("Tracy")).toBe("tracy@pharmaxis.com");
    expect(toStaffEmail("tracy@pharmaxis.com")).toBe("tracy@pharmaxis.com");
    expect(toStaffEmail("tracy@gmail.com")).toBeNull();
  });
  it("rejects short, repeated and sequential PINs", () => {
    expect(pinError("482915")).toBeNull();
    expect(pinError("12345")).not.toBeNull();
    for (const weak of ["000000", "123456", "234567", "890123", "654321", "210987"]) expect(pinError(weak)).not.toBeNull();
  });
  it("explains login failures", () => {
    expect(staffLoginMessage("invalid", null, 1)).toMatch(/1 attempt left/);
    expect(staffLoginMessage("locked")).toMatch(/locked/);
    expect(parseDbError({ message: "weak_pin: avoid repeated or sequential digits" }).message).toMatch(/less predictable/);
  });
});
