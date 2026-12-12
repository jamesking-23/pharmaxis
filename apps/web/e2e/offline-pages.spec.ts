import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

test("pages opened before still load offline, with an offline banner", async ({ page, context }) => {
  await login(page, OWNER);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The worker controls the page after a reload; from then on every page opened is saved.
  await page.reload();
  for (const path of ["/dashboard", "/inventory", "/sales"]) {
    await page.goto(path);
    await expect(page.locator("main")).toBeVisible();
  }
  const inventoryText = await page.goto("/inventory").then(() => page.locator("main h1").first().innerText());

  await context.setOffline(true);

  // Full reload of a saved page.
  await page.reload();
  await expect(page.locator("main h1").first()).toHaveText(inventoryText);
  await expect(page.getByText("Offline — showing the last saved copy")).toBeVisible();

  // In-app navigation via the sidebar to another saved page.
  await page.locator("aside a[href='/dashboard']").first().click();
  await page.waitForURL(/\/dashboard/);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByText("You're offline")).toHaveCount(0);

  // An address that is not a saved page: the offline page, not a browser error.
  await page.goto("/not-a-page").catch(() => undefined);
  await expect(page.getByText("You're offline")).toBeVisible();

  await context.setOffline(false);
});

test("menu pages never opened on this device also load offline", async ({ page, context }) => {
  await login(page, OWNER);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // the worker now controls the page; the app asks it to save the menu pages
  // Wait until the background warm-up has saved a page this test never opens online.
  await expect
    .poll(() => page.evaluate(async () => {
      for (const name of await caches.keys()) if (await (await caches.open(name)).match(`${location.origin}/inventory/expiry`)) return true;
      return false;
    }), { timeout: 60_000 })
    .toBe(true);
  await context.setOffline(true);
  await page.goto("/inventory/expiry");
  await expect(page.locator("main h1").first()).toBeVisible();
  await expect(page.getByText("You're offline")).toHaveCount(0);
  await expect(page.getByText("Offline — showing the last saved copy")).toBeVisible();
  await context.setOffline(false);
});
