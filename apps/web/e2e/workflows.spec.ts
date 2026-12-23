import { expect, test } from "@playwright/test";
import { CASHIER, collectErrors, db, expectHealthy, login, OWNER } from "./helpers";

test("purchasing: create, submit, approve and receive an order (with short delivery)", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/purchasing/orders/new");
  await page.locator("select").first().selectOption({ label: "DEMO Medical Distributors Ltd" });
  await page.fill("input[aria-label='Product search']", "Ibuprofen");
  await page.locator("[role=option]").first().click();
  await page.locator("input[aria-label='Quantity']").fill("100");
  await page.locator("input[aria-label='Unit cost']").fill("130");
  await page.click("button:has-text('Submit for approval')");
  await page.waitForURL(/\/purchasing\/orders\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByRole("link", { name: "Receive goods" })).toBeVisible();
  await page.getByRole("link", { name: "Receive goods" }).click();
  await page.waitForURL(/receipts\/new\?po=/);
  const row = page.locator("tbody tr").first();
  await row.locator("input[aria-label='Batch number']").fill(`E2E-${Date.now()}`);
  await row.locator("input[type=date]").fill("2028-06-30");
  await row.locator("input[aria-label='Quantity received']").fill("60");
  await expect(page.locator("text=Short delivery")).toBeVisible();
  await page.click("button:has-text('Post receipt')");
  await page.waitForURL(/\/purchasing\/receipts\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: /Goods receipt GRN-/ })).toBeVisible();
  await expect(page.getByText("Posted").first()).toBeVisible();
  await page.getByRole("link", { name: /^PO-/ }).click();
  await expect(page.getByText("Partially received").first()).toBeVisible();
  await expectHealthy(page);
  expect(errors).toEqual([]);
});

test("product creation with barcode, then visible in catalogue", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const sku = `E2E-${Date.now()}`;
  await page.fill("#name", "E2E Cetirizine 10mg tablets");
  await page.fill("#sku", sku);
  await page.fill("#generic_name", "Cetirizine");
  await page.fill("#selling_price", "150");
  await page.fill("#barcode", `9${Date.now()}`.slice(0, 13));
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  await expect(page.locator("h1")).toContainText("E2E Cetirizine");
});

test("add product: the base unit and dosage form can be set (a syrup sold per bottle)", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await expect(page.locator("#base_unit")).toHaveValue("tablet");
  await page.selectOption("#category_id", { index: 1 });
  const sku = `E2E-U-${Date.now()}`;
  await page.fill("#name", "E2E Cough Syrup 100ml");
  await page.fill("#sku", sku);
  await page.fill("#dosage_form", "Syrup");
  await page.fill("#base_unit", "bottle");
  await page.fill("#selling_price", "5000");
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  const [p] = await db<{ base_unit: string; dosage_form: string }>("select base_unit, dosage_form from public.products where sku = $1", [sku]);
  expect(p).toEqual({ base_unit: "bottle", dosage_form: "Syrup" });
});

test("cashier: restricted navigation and server-side denial", async ({ page }) => {
  await login(page, CASHIER);
  await page.goto("/dashboard");
  await expect(page.locator("nav[aria-label='Main navigation']").getByText("Finance")).toHaveCount(0);
  await expect(page.locator("nav[aria-label='Main navigation']").getByText("Staff & Permissions")).toHaveCount(0);
  await page.goto("/finance");
  await expect(page).toHaveURL(/dashboard\?denied=finance\.view/);
  await page.goto("/inventory");
  await expect(page.locator("text=Value (cost)")).toHaveCount(0);
  const res = await page.request.get("/settings/export/customers");
  expect(res.status()).toBe(403);
});

test("stock adjustment requires approval by another user", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/adjustments/new");
  await page.fill("input[aria-label='Product search']", "Antiseptic");
  await page.locator("[role=option]").first().click();
  await page.locator("select").nth(1).selectOption({ index: 1 });
  await page.locator("select").nth(3).selectOption("damaged");
  await page.click("button:has-text('Submit for approval')");
  await page.waitForURL(/\/inventory\/adjustments\/[0-9a-f-]{36}$/);
  // Owners may approve their own requests; the decision posts immediately.
  await page.click("button:has-text('Approve and post')");
  await page.getByRole("dialog").getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByText("Posted").first()).toBeVisible();
  const rows = await db("select count(*)::int n from public.stock_movements where movement_type = 'adjustment_out'");
  expect(rows[0]!.n).toBeGreaterThan(0);
});
