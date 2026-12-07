import { expect, test } from "@playwright/test";
import { collectErrors, login, OWNER } from "./helpers";

// Regression tests: a failed validation must keep what the user typed
// (except passwords) instead of resetting the whole form.

test("signup keeps name and email when the password is rejected", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/signup");
  await page.fill("#fullName", "Amina Nakato");
  await page.fill("#email", "amina.form-test@example.com");
  await page.fill("#password", "short1");
  await page.fill("#confirmPassword", "short1");
  // Live checklist reflects the rules before submitting.
  await expect(page.getByRole("list", { name: "Password requirements" }).getByText("At least 10 characters")).toBeVisible();
  await page.click("button[type=submit]");
  await expect(page.getByText("Use at least 10 characters").first()).toBeVisible();
  await expect(page.locator("#fullName")).toHaveValue("Amina Nakato");
  await expect(page.locator("#email")).toHaveValue("amina.form-test@example.com");
  await expect(page.locator("#password")).toHaveValue("");
  await expect(page.locator("#confirmPassword")).toHaveValue("");

  // Mismatched confirmation is caught without losing the other fields.
  await page.fill("#password", "LongEnough2026x");
  await page.fill("#confirmPassword", "LongEnough2026y");
  await page.click("button[type=submit]");
  await expect(page.getByText("Passwords do not match")).toBeVisible();
  await expect(page.locator("#fullName")).toHaveValue("Amina Nakato");
  await expect(page.locator("#email")).toHaveValue("amina.form-test@example.com");

  // Show/hide toggle works.
  await page.fill("#password", "Visible2026abc");
  await page.getByRole("button", { name: "Show password" }).first().click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  expect(errors).toEqual([]);
});

test("login keeps the email after a wrong password and allows an immediate retry", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", OWNER);
  await page.fill("#password", "definitely-wrong-1");
  await page.click("button[type=submit]");
  await expect(page.getByText("Incorrect email or password.").first()).toBeVisible();
  await expect(page.locator("#email")).toHaveValue(OWNER);
  await expect(page.locator("#password")).toHaveValue("");
  await login(page, OWNER);
});

test("a failed server-side save keeps the form contents", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  await page.fill("input[name=name]", "Form preservation test product");
  await page.fill("input[name=sku]", "DEMO-PCM500"); // duplicate SKU from the demo data → server rejects
  await page.fill("input[name=selling_price]", "1234");
  await page.click("button[type=submit]");
  await expect(page.getByText(/already|exists|duplicate|in use/i).first()).toBeVisible();
  await expect(page.locator("input[name=name]")).toHaveValue("Form preservation test product");
  await expect(page.locator("input[name=selling_price]")).toHaveValue("1234");
});
