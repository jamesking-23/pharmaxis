import { expect, test } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

// Staff system logins: the admin creates <name>@pharmaxis.shop with a PIN; the staff member signs in
// with that login and PIN, and the browser remembers the login so later only the PIN is needed.
test("admin creates a staff login with a PIN; staff sign in with the PIN", async ({ page, context }) => {
  const errors = collectErrors(page);
  const name = `e2e${Date.now() % 1_000_000}`;
  await login(page, OWNER);
  await page.goto("/staff");
  await page.getByRole("button", { name: "Add staff" }).click();
  await page.getByPlaceholder("e.g. Ivan Kayanja").fill("Tracy Namutebi");
  await expect(page.getByLabel("Login name")).toHaveValue(/^tracynamutebi\d*$/);
  await page.getByLabel("Login name").fill(name);
  await page.getByRole("dialog").locator("select").first().selectOption({ label: "Cashier" });
  await page.getByLabel("PIN", { exact: true }).fill("123456");
  await expect(page.getByText("Avoid repeated or sequential digits.")).toBeVisible();
  await page.getByLabel("PIN", { exact: true }).fill("482915");
  await page.getByLabel("Confirm PIN", { exact: true }).fill("482915");
  await page.getByRole("button", { name: "Create login" }).click();
  await expect(page.getByTestId("created-email")).toHaveText(`${name}@pharmaxis.shop`);
  const [cred] = await db<{ pin_hash: string }>("select pin_hash from public.staff_credentials where login_email = $1", [`${name}@pharmaxis.shop`]);
  expect(cred!.pin_hash).not.toContain("482915");

  await context.clearCookies();
  await page.goto("/login?mode=staff");
  await page.locator("#login").fill(name);
  await page.locator("#pin").fill("111112");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/Incorrect login or PIN/).first()).toBeVisible();
  await page.locator("#pin").fill("482915");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);

  // Signed out, but the login is remembered: only the PIN is asked for.
  const keep = (await context.cookies()).filter((c) => c.name === "px_staff_login");
  await context.clearCookies();
  await context.addCookies(keep);
  await page.goto("/login");
  await expect(page.getByText(`${name}@pharmaxis.shop`)).toBeVisible();
  await page.locator("#pin").fill("482915");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
  expect(errors).toEqual([]);
});
