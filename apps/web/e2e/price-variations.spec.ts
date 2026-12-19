import { expect, test } from "@playwright/test";
import { collectErrors, db, expectHealthy, login, OWNER } from "./helpers";

test("new product priced by profit %: selling price is worked out from the purchase price", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const name = `E2E Markup ${Date.now()}`;
  await page.fill("#name", name);
  await page.getByRole("radio", { name: "Profit %" }).click();
  await page.fill("#default_purchase_price", "2400/12"); // box price / units per box = 200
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
  const [org] = await db<{ id: string }>("select id from public.organisations where name like 'DEMO%' limit 1");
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
  await page.getByLabel("Percentage", { exact: true }).fill("10");
  await expect(page.getByText("UGX 1,100")).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Apply to 1 product" }).click();
  await expect(page.getByText("1 product repriced")).toBeVisible();
  const rows = await db<{ name: string; selling_price: string }>("select name, selling_price from public.products where sku like $1 order by name", [`${tag}-%`]);
  expect(rows.map((r) => [r.name, Number(r.selling_price)])).toEqual([[`${tag} One`, 1100], [`${tag} Two`, 2000]]);
  await expect(page.getByText("+10% on 1 product").first()).toBeVisible();
  await expectHealthy(page);
  expect(errors).toEqual([]);
});

test("add product matches the Android app: how it is sold, packs, batch and expiry", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const name = `E2E Amoxil ${Date.now()}`;
  await page.fill("#name", name);
  await expect(page.getByRole("radio", { name: "Tablets" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("radio", { name: "Capsules" }).click();
  await page.fill("#per_strip", "10");
  await page.fill("#strips_per_box", "10");
  await expect(page.getByText("1 Box = 10 Strips = 100 capsules")).toBeVisible();
  await page.fill("#selling_price", "300");
  await expect(page.locator("#strip_price")).toHaveAttribute("placeholder", "3000");
  await page.fill("#box_price", "27000");
  await page.fill("#initial_batch_number", "AMX-77");
  await page.locator("input[name=initial_expiry_date]").fill("2029-03-31");
  await expect(page.getByText("31/03/2029")).toBeVisible();
  // Stock being added, counted in boxes → stored in capsules
  await page.fill("#stock_qty", "2");
  await page.selectOption("#stock_unit", "Box");
  await expect(page.getByText(/Adds 200 capsules to stock/)).toBeVisible();
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  await expect(page.getByText("AMX-77")).toBeVisible();
  const [p] = await db<{ id: string; base_unit: string; dosage_form: string; b: string; e: string }>("select id, base_unit, dosage_form, initial_batch_number b, initial_expiry_date::text e from public.products where name = $1", [name]);
  expect([p!.base_unit, p!.dosage_form, p!.b, p!.e]).toEqual(["capsule", "Capsule", "AMX-77", "2029-03-31"]);
  const units = await db<{ name: string; factor: number; selling_price: string }>("select name, factor, selling_price from public.product_units where product_id = $1 order by factor", [p!.id]);
  expect(units.map((u) => [u.name, u.factor, Number(u.selling_price)])).toEqual([["Strip", 10, 3000], ["Box", 100, 27000]]);
  const stock = await db<{ qty: number; batch_number: string; e: string }>("select qty_on_hand qty, batch_number, expiry_date::text e from public.batches where product_id = $1", [p!.id]);
  expect(stock).toEqual([{ qty: 200, batch_number: "AMX-77", e: "2029-03-31" }]);

  // POS: the list shows no pack buttons; the cart asks capsule / strip / box and blocks payment until chosen.
  await page.goto("/pos");
  const search = page.locator("input[aria-label='Search products or scan a barcode']");
  await expect(search).toBeEnabled();
  await search.fill(name);
  await expect(page.locator("section li").filter({ hasText: name }).getByRole("button", { name: /\+Strip|\+Box/ })).toHaveCount(0);
  await page.keyboard.press("Enter");
  const cart = page.locator("aside");
  await expect(cart.getByText(name).first()).toBeVisible();
  const pay = cart.getByRole("button", { name: /^Pay/ });
  await expect(pay).toBeDisabled();
  await expect(page.getByTestId("unit-choice-needed")).toBeVisible();
  await page.keyboard.press("F9");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await cart.getByRole("radio", { name: /Strip/ }).click();
  await expect(page.getByTestId("unit-choice-needed")).toHaveCount(0);
  await expect(pay).toBeEnabled();
  await expect(pay).toContainText("3,000");
  expect(errors).toEqual([]);
});

test("a bottle has no strips or boxes; a device needs no expiry", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  await page.getByRole("radio", { name: "Bottle" }).click();
  await expect(page.locator("#per_strip")).toHaveCount(0);
  await expect(page.getByRole("spinbutton", { name: /^Price per bottle/ })).toBeVisible();
  await page.getByRole("radio", { name: "Piece / device" }).click();
  await expect(page.getByRole("checkbox", { name: /Batches require an expiry date/ })).not.toBeChecked();
  const name = `E2E Thermometer ${Date.now()}`;
  await page.fill("#name", name);
  await page.fill("#selling_price", "15000");
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  const [p] = await db<{ base_unit: string; requires_expiry: boolean; n: number }>("select base_unit, requires_expiry, (select count(*)::int from public.product_units u where u.product_id = p.id) n from public.products p where name = $1", [name]);
  expect(p).toEqual({ base_unit: "piece", requires_expiry: false, n: 0 });
});

test("info icons explain inputs on hover and on click", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const tip = page.getByRole("button", { name: "What is expiry date?" });
  await tip.hover();
  await expect(page.getByRole("tooltip")).toContainText("must not be sold");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.getByRole("button", { name: "What is batch number?" }).click();
  await expect(page.getByRole("tooltip")).toContainText("recall");
  await page.mouse.move(0, 0);
  await expect(page.getByRole("tooltip")).toContainText("recall"); // clicked tips stay open
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  expect(await page.locator("[data-info-tip]").count()).toBeGreaterThan(15);
});

test("edit product: change a batch's quantity, batch number and expiry, and add more stock", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const name = `E2E Edit Stock ${Date.now()}`;
  await page.fill("#name", name);
  await page.fill("#selling_price", "300");
  await page.fill("#initial_batch_number", "ED-1");
  await page.locator("input[name=initial_expiry_date]").fill("2030-05-31");
  await page.fill("#stock_qty", "1");
  await page.selectOption("#stock_unit", "Box");
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  await page.goto(`/inventory/products/${id}/edit`);
  await page.getByLabel("Quantity of ED-1").fill("90");
  await page.getByLabel("Batch number of ED-1").fill("ED-1B");
  await page.locator(`input[name^="batch."][name$=".expiry_date"]`).fill("2030-06-30");
  await page.fill("#stock_note", "Recount");
  await page.fill("#add_qty", "2");
  await page.selectOption("#add_unit", "Strip");
  await page.fill("#add_batch_number", "ED-2");
  await page.locator("input[name=add_expiry_date]").fill("2031-01-31");
  await expect(page.getByText(/Adds 20 tablets as a new batch/)).toBeVisible();
  await page.click("button:has-text('Save changes')");
  await page.waitForURL(new RegExp(`/inventory/products/${id}$`));
  const stock = await db<{ batch_number: string; qty: number; e: string }>("select batch_number, qty_on_hand qty, expiry_date::text e from public.batches where product_id = $1 order by batch_number", [id]);
  expect(stock).toEqual([{ batch_number: "ED-1B", qty: 90, e: "2030-06-30" }, { batch_number: "ED-2", qty: 20, e: "2031-01-31" }]);
  const [adj] = await db<{ status: string; notes: string }>("select a.status, a.notes from public.stock_adjustments a join public.stock_adjustment_lines l on l.adjustment_id = a.id join public.batches b on b.id = l.batch_id where b.product_id = $1", [id]);
  expect(adj).toEqual({ status: "posted", notes: "Recount" });
  expect(errors).toEqual([]);
});

test("edit product: correct and remove barcodes, set the lowest selling price; errors show as a banner", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  const name = `E2E Barcodes ${Date.now()}`;
  const code = `${Date.now()}`.slice(-12);
  await page.fill("#name", name);
  await page.fill("#selling_price", "500");
  await expect(page.getByRole("button", { name: "Scan barcode with the camera" }).first()).toBeVisible();
  await page.fill("#barcode", code);
  await page.fill("#min_selling_price", "420");
  await page.click("button:has-text('Create product')");
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  const [p] = await db<{ m: string }>("select min_selling_price m from public.products where id = $1", [id]);
  expect(Number(p!.m)).toBe(420);

  await page.goto(`/inventory/products/${id}/edit`);
  const [bc] = await db<{ id: string }>("select id from public.product_barcodes where product_id = $1", [id]);
  await page.locator(`input[name="barcode_edit.${bc!.id}"]`).fill(`${code}9`);
  await page.fill("#barcode", `${code}8`);
  await page.fill("#min_selling_price", "");
  await page.click("button:has-text('Save changes')");
  await page.waitForURL(new RegExp(`/inventory/products/${id}$`));
  const codes = await db<{ barcode: string }>("select barcode from public.product_barcodes where product_id = $1 order by barcode", [id]);
  expect(codes.map((c) => c.barcode)).toEqual([`${code}8`, `${code}9`]);
  expect((await db<{ m: string | null }>("select min_selling_price m from public.products where id = $1", [id]))[0]!.m).toBeNull();

  // Clearing one removes it; a bad value shows a banner at the top of the form.
  await page.goto(`/inventory/products/${id}/edit`);
  await page.locator(`input[name="barcode_edit.${bc!.id}"]`).fill("");
  await page.fill("#selling_price", "-5");
  await page.click("button:has-text('Save changes')");
  await expect(page.getByTestId("form-error")).toBeVisible();
  await page.fill("#selling_price", "500");
  await page.click("button:has-text('Save changes')");
  await page.waitForURL(new RegExp(`/inventory/products/${id}$`));
  expect((await db<{ barcode: string }>("select barcode from public.product_barcodes where product_id = $1", [id])).map((c) => c.barcode)).toEqual([`${code}8`]);
  expect(errors).toEqual([]);
});
