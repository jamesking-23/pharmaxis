import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

// A staff PIN login cannot create a pharmacy, add a branch, or change a password, even as an administrator.
test("staff login cannot create a pharmacy or branch, or change a password", async ({ page, context }) => {
  const name = `lim${Date.now() % 1_000_000}`;
  await login(page, OWNER);
  await page.goto("/branches");
  await expect(page.getByRole("button", { name: "New branch" })).toBeVisible();
  await page.goto("/staff");
  await page.getByRole("button", { name: "Add staff" }).click();
  await page.getByPlaceholder("e.g. Ivan Kayanja").fill("Limit Tester");
  await page.getByLabel("Login name").fill(name);
  await page.getByRole("dialog").locator("select").first().selectOption({ label: "Administrator" });
  await page.getByLabel("PIN", { exact: true }).fill("482915");
  await page.getByLabel("Confirm PIN", { exact: true }).fill("482915");
  await page.getByRole("button", { name: "Create login" }).click();
  await expect(page.getByTestId("created-email")).toHaveText(`${name}@pharmaxis.shop`);

  await context.clearCookies();
  await page.goto("/login?mode=staff");
  await page.locator("#login").fill(name);
  await page.locator("#pin").fill("482915");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);

  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Your pharmacies" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create another pharmacy" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Change password" })).toHaveCount(0);
  await expect(page.getByText("Only the pharmacy owner can change it.")).toBeVisible();

  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "Staff logins have no password" })).toBeVisible();
  await expect(page.getByLabel("New password")).toHaveCount(0);

  await page.goto("/onboarding?new=1");
  await page.waitForURL(/\/dashboard/);

  await page.goto("/branches");
  await expect(page.getByRole("heading", { name: "Branches" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New branch" })).toHaveCount(0);
});
