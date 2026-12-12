import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

test("the bell's Clear button clears the badge until an alert grows, and cleared alerts can be shown again", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/dashboard");
  const bell = page.locator("[data-tour='alerts'] > button");
  await page.click("[data-tour='alerts'] > button");
  const clear = page.getByRole("button", { name: "Clear notifications" });
  const menu = page.locator("[data-tour='alerts'] [role=menu]");
  await expect(menu.getByText(/No alerts|Expired|Low stock|Expiring|alerts could not/i).first()).toBeVisible();
  test.skip(!(await clear.isVisible()), "the demo data has no operational alerts");
  await clear.click();
  await expect(menu).toContainText("All caught up");
  await expect(bell.locator("span.bg-danger-600")).toHaveCount(0);

  await page.reload();
  await expect(page.locator("[data-tour='alerts'] > button span.bg-danger-600")).toHaveCount(0);
  await page.click("[data-tour='alerts'] > button");
  await menu.getByRole("button", { name: /Show cleared alerts/ }).click();
  await expect(menu.locator("a").first()).toBeVisible();
});
