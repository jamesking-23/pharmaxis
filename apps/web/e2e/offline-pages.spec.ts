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

  // A page never opened on this device: the offline page, not a browser error.
  await page.goto("/compliance").catch(() => undefined);
  await expect(page.getByText("You're offline")).toBeVisible();

  await context.setOffline(false);
});
