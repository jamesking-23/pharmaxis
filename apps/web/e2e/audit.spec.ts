import { expect, test, type Page } from "@playwright/test";
import { CASHIER, collectErrors, db, expectHealthy, login, OWNER, ROUTES } from "./helpers";

/** The page itself must never scroll sideways (wide tables scroll inside their own box). */
async function expectNoSideScroll(page: Page, route: string) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over, `${route} scrolls sideways by ${over}px`).toBeLessThanOrEqual(1);
}

test("a cashier can open every page without crashes (denied pages send them back)", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, CASHIER);
  for (const route of ROUTES) {
    const res = await page.goto(route);
    expect(res?.status(), route).toBeLessThan(400);
    await expect(page.locator("h1").first(), route).toBeVisible();
    await expectHealthy(page);
  }
  expect(errors).toEqual([]);
});

test("every page fits a phone screen", async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = collectErrors(page);
  await login(page, OWNER);
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.locator("h1").first(), route).toBeVisible();
    await expectHealthy(page);
    await expectNoSideScroll(page, route);
  }
  expect(errors).toEqual([]);
  await page.close();
});

test("no internal link on any page is broken", async ({ page }) => {
  await login(page, OWNER);
  const seen = new Set<string>();
  for (const route of ROUTES) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!));
    for (const h of hrefs) if (!h.includes("/export") && !h.startsWith("/auth/")) seen.add(h.split("#")[0]);
  }
  const broken: string[] = [];
  for (const href of seen) {
    const res = await page.request.get(href);
    if (res.status() >= 400) broken.push(`${href} → ${res.status()}`);
  }
  expect(broken).toEqual([]);
});

test("unknown records show a not-found page, not a crash", async ({ page }) => {
  await login(page, OWNER);
  const ghost = "00000000-0000-4000-8000-000000000000";
  for (const path of [`/inventory/products/${ghost}`, `/sales/${ghost}`, `/customers/${ghost}`, `/purchasing/orders/${ghost}`, `/purchasing/suppliers/${ghost}`, "/inventory/products/not-a-uuid"]) {
    await page.goto(path);
    await expectHealthy(page);
    await expect(page.locator("body"), path).toContainText(/not found|could not be found|doesn.t exist/i);
  }
});

test("add product rejects bad input and a double click creates one product", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/inventory/products/new");
  await page.selectOption("#category_id", { index: 1 }); // a category is required
  // Empty form: stays on the page with a message
  await page.getByRole("button", { name: /^Create product/ }).click();
  await expect(page).toHaveURL(/products\/new/);
  // Weird but valid name, negative price is refused
  const name = `Ünïcode 💊 test ${Date.now()} — "quotes" & <tags>`;
  await page.getByLabel(/^Product name/).fill(name);
  await page.getByRole("radio", { name: "Tablets" }).click();
  await page.getByRole("spinbutton", { name: /^Price per tablet/ }).fill("-500");
  await page.getByRole("button", { name: /^Create product/ }).click();
  await expect(page).toHaveURL(/products\/new/);
  await page.getByRole("spinbutton", { name: /^Price per tablet/ }).fill("500");
  const btn = page.getByRole("button", { name: /^Create product/ });
  await btn.dblclick();
  await page.waitForURL(/\/inventory\/products\/[0-9a-f-]{36}$/);
  await expect(page.locator("h1")).toContainText("Ünïcode 💊");
  const rows = await db<{ n: string }>("select count(*)::text n from products where name = $1", [name]);
  expect(rows[0].n).toBe("1");
  expect(errors).toEqual([]);
});
