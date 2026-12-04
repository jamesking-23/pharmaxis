import { expect, test } from "@playwright/test";
import { collectErrors, db, expectHealthy, login, OWNER } from "./helpers";

test("new product priced by profit %: selling price is worked out from the purchase price", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  const name = `E2E Markup ${Date.now()}`;
  await page.fill("#name", name);
  await page.getByRole("radio", { name: "Profit %" }).click();
  await page.fill("#default_purchase_price", "200");
  await page.fill("#profit_pct", "25");
  await expect(page.locator("#selling_price")).toHaveValue("250");
  await page.fill("#profit_pct", "33");
  await expect(page.locator("#selling_price")).toHaveValue("266");
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  const [p] = await db<{ selling_price: string; default_purchase_price: string }>("select selling_price, default_purchase_price from public.products where name = $1", [name]);
  expect(Number(p!.selling_price)).toBe(266);
  expect(Number(p!.default_purchase_price)).toBe(200);
  expect(errors).toEqual([]);
});

test("price variations: edit for all, untick one product, apply an increase", async ({ page }) => {
  const errors = collectErrors(page);
  const tag = `PV${Date.now()}`;
  const [org] = await db<{ id: string }>("select org_id id from public.products limit 1");
  const [cat] = await db<{ id: string }>("insert into public.product_categories (org_id, name) values ($1, $2) returning id", [org!.id, `E2E ${tag}`]);
  for (const [n, price] of [["One", 1000], ["Two", 2000]] as const) {
    await db("insert into public.products (org_id, sku, name, base_unit, selling_price, category_id) values ($1, $2, $3, 'tablet', $4, $5)", [org!.id, `${tag}-${n}`, `${tag} ${n}`, price, cat!.id]);
  }
  await login(page, OWNER);
  await page.goto("/inventory");
  await page.getByRole("link", { name: "Price variations" }).click();
  await page.waitForURL(/\/inventory\/price-variations/);
  await page.getByRole("combobox", { name: "Category" }).selectOption({ label: `E2E ${tag}` });
  await expect(page.getByText(`${tag} One`)).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.getByRole("button", { name: "Edit for all" }).click();
  await expect(page.getByRole("checkbox", { name: `Untick ${tag} One` })).toBeChecked();
  await page.getByRole("checkbox", { name: `Untick ${tag} Two` }).uncheck();
  await page.getByLabel("Percentage").fill("10");
  await expect(page.getByText("UGX 1,100")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Apply to 1 product" }).click();
  await expect(page.getByText("1 product repriced")).toBeVisible();
  const rows = await db<{ name: string; selling_price: string }>("select name, selling_price from public.products where sku like $1 order by name", [`${tag}-%`]);
  expect(rows.map((r) => [r.name, Number(r.selling_price)])).toEqual([[`${tag} One`, 1100], [`${tag} Two`, 2000]]);
  await expect(page.getByText("+10% on 1 product")).toBeVisible();
  await expectHealthy(page);
  expect(errors).toEqual([]);
});
