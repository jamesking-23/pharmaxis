import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

test("profit and loss shows total sold and profit in plain words, no account codes", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/reports/profit?from=2026-01-01&to=2026-12-31");
  await expect(page.getByRole("cell", { name: "Total sold" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /^(Total profit|Overall loss)$/ })).toBeVisible();
  await expect(page.getByText(/4000 · |5000 · |5100 · /)).toHaveCount(0);
  await page.goto("/finance?from=2026-01-01&to=2026-12-31");
  await expect(page.getByRole("cell", { name: "Total sold" })).toBeVisible();
  await expect(page.getByText(/4000 · |5000 · /)).toHaveCount(0);
});
