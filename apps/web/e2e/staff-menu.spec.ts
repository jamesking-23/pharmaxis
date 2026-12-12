import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

test("staff row actions sit under one ⋯ menu that opens each dialog", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/staff");
  const trigger = page.getByRole("button", { name: /^Actions for / }).first();
  await expect(trigger).toBeVisible();
  // The old row of buttons is gone from the table.
  await expect(page.locator("table").getByRole("button", { name: "Suspend", exact: true })).toHaveCount(0);

  await trigger.click();
  const menu = page.getByRole("menu", { name: /^Actions for / });
  for (const item of ["Roles", "Photo", "Remove"]) await expect(menu.getByRole("menuitem", { name: item, exact: true })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Roles", exact: true }).click();
  await expect(menu).toBeHidden();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toContainText("Roles for");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  await trigger.click();
  await page.getByRole("menuitem", { name: /^(Suspend|Restore)$/ }).click();
  await expect(page.locator("dialog[open]")).toContainText(/Suspend|Restore/);
  await page.locator("dialog[open]").getByRole("button", { name: "Cancel" }).click();

  // Escape closes the menu without acting.
  await trigger.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("the staff ⋯ menu fits a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, OWNER);
  await page.goto("/staff");
  await page.getByRole("button", { name: /^Actions for / }).first().click();
  const box = await page.getByRole("menu", { name: /^Actions for / }).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
});
