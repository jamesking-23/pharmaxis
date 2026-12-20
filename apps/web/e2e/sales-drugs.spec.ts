import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

test("sales history lists the drugs sold instead of the cashier", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/sales?from=2020-01-01&to=2030-12-31");
  await expect(page.getByRole("columnheader", { name: "Drugs sold" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Cashier" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: / × \d/ }).first()).toBeVisible();
});
