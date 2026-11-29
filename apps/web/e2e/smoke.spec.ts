import { expect, test } from "@playwright/test";
import { collectErrors, expectHealthy, expectNoServerDbErrors, login, OWNER } from "./helpers";

const ROUTES = [
  "/dashboard", "/sales", "/cash-sessions", "/inventory", "/inventory?view=low", "/inventory/products", "/inventory/expiry", "/inventory/movements",
  "/inventory/adjustments", "/inventory/adjustments/new", "/inventory/transfers", "/inventory/transfers/new", "/inventory/stocktakes", "/inventory/conflicts", "/inventory/import",
  "/inventory/products/new", "/purchasing/orders", "/purchasing/orders/new", "/purchasing/receipts", "/purchasing/receipts/new", "/purchasing/suppliers", "/purchasing/payables",
  "/customers", "/customers/new", "/prescriptions", "/prescriptions/new", "/finance", "/finance/expenses", "/finance/journal", "/finance/receivables", "/finance/accounts",
  "/reports", "/compliance", "/compliance?register=prescriptions", "/compliance/inspections", "/compliance/requirements", "/compliance/audit", "/branches", "/staff", "/staff/roles",
  "/settings", "/settings/devices", "/account",
];

test("every module page renders for the owner without errors", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  for (const route of ROUTES) {
    const res = await page.goto(route);
    expect(res?.status(), route).toBeLessThan(400);
    await expect(page.locator("h1").first(), route).toBeVisible();
    await expectHealthy(page);
  }
  expect(errors).toEqual([]);
  await expectNoServerDbErrors();
});

test("detail pages open from their lists", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  for (const [list, pattern] of [
    ["/inventory/products", /\/inventory\/products\/[0-9a-f-]{36}$/],
    ["/sales", /\/sales\/[0-9a-f-]{36}$/],
    ["/purchasing/orders", /\/purchasing\/orders\/[0-9a-f-]{36}$/],
    ["/purchasing/suppliers", /\/purchasing\/suppliers\/[0-9a-f-]{36}$/],
    ["/customers", /\/customers\/[0-9a-f-]{36}$/],
    ["/finance/journal", /\/finance\/journal\/[0-9a-f-]{36}$/],
  ] as const) {
    await page.goto(list);
    await page.locator("tbody tr a").first().click();
    await page.waitForURL(pattern);
    await expect(page.locator("h1").first()).toBeVisible();
    await expectHealthy(page);
  }
  // Batch detail from a product's batches tab
  await page.goto("/inventory/products");
  await page.locator("tbody tr a").first().click();
  await page.getByRole("link", { name: /^Batches/ }).click();
  await page.waitForURL(/tab=batches/);
  await page.locator("tbody tr a").first().click();
  await expect(page.locator("h1")).toContainText("Batch");
  expect(errors).toEqual([]);
  await expectNoServerDbErrors();
});

test("every report renders and exports", async ({ page, request }) => {
  await login(page, OWNER);
  await page.goto("/reports");
  const links = await page.locator("a[href^='/reports/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
  expect(links.length).toBeGreaterThan(15);
  for (const href of links) {
    await page.goto(href);
    await expect(page.locator("h1")).toBeVisible();
    await expectHealthy(page);
    await expect(page.locator("text=Method:")).toBeVisible();
  }
  const cookies = await page.context().cookies();
  const res = await request.get("/reports/sales-daily/export", { headers: { cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") } });
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("# Daily sales");
});
