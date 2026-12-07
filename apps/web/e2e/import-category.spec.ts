import { test, expect } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

test("import: the Choose file button opens the picker, rows without a category are refused, a stock list imports", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/import");
  // Clicking the button must open the file picker (a help button inside the label used to swallow the click).
  const chooser = page.waitForEvent("filechooser", { timeout: 5000 });
  await page.getByText("Choose CSV file").click();
  const fc = await chooser;
  const name = `Import Test ${Date.now()}`;
  await fc.setFiles({ name: "stock.csv", mimeType: "text/csv", buffer: Buffer.from(`Product name,Price per unit,Category\n${name} A,500,\n`) });
  await expect(page.getByText(/category is empty/)).toBeVisible();
  await page.getByTestId("import-file").setInputFiles({ name: "stock.csv", mimeType: "text/csv", buffer: Buffer.from(`Product name,Price per unit,Category\n${name} A,500,E2E Imported\n`) });
  await page.getByRole("button", { name: /Import 1 product/ }).click();
  await expect(page.getByText(/1 new product\(s\)/).first()).toBeVisible();
  const rows = await db<{ cat: string }>("select c.name as cat from public.products p join public.product_categories c on c.id = p.category_id where p.name = $1", [`${name} A`]);
  expect(rows[0]?.cat).toBe("E2E Imported");
  // An Excel file gets a clear message instead of nothing.
  await page.getByTestId("import-file").setInputFiles({ name: "list.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("x") });
  await expect(page.getByText(/not CSV/).first()).toBeVisible();
  // The advanced products tab opens its picker too.
  await page.goto("/inventory/import?tab=products");
  const chooser2 = page.waitForEvent("filechooser", { timeout: 5000 });
  await page.getByText("Choose a CSV file").click();
  await chooser2;
  expect(errors).toEqual([]);
});

test("new product: a category is required and can be created on the spot", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  const name = `Cat Spot ${Date.now()}`;
  await page.fill("#name", name);
  await page.fill("#selling_price", "1500");
  await page.getByRole("button", { name: /Create product|Save product/ }).click();
  // The browser blocks the submit because the category is required.
  expect(await page.locator("#category_id").evaluate((el) => (el as HTMLSelectElement).validity.valueMissing)).toBe(true);
  const catName = `Spot Cat ${Date.now()}`;
  await page.selectOption("#category_id", "__new__");
  await page.getByTestId("new-category-name").fill(catName);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator("#category_id option:checked")).toHaveText(catName);
  await page.getByRole("button", { name: /Create product|Save product/ }).click();
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}/);
  const rows = await db<{ cat: string }>("select c.name as cat from public.products p join public.product_categories c on c.id = p.category_id where p.name = $1", [name]);
  expect(rows[0]?.cat).toBe(catName);
});
