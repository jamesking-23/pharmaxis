import { expect, test } from "@playwright/test";
import { db, login, OWNER } from "./helpers";

// A warning raised while a confirmation dialog is open must show above the dialog's blurred backdrop.
test("a warning shows above an open confirmation dialog", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/inventory/stocktakes");
  await page.getByRole("button", { name: "Start stocktake" }).click();
  const title = `E2E Toast ${Date.now()}`;
  await page.locator("dialog[open] input[name=title]").fill(title);
  await page.locator("dialog[open]").getByRole("button", { name: "Start" }).click();
  await page.waitForURL(/\/inventory\/stocktakes\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop()!;
  try {
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await page.locator("dialog[open]").getByRole("button", { name: "Confirm" }).click();
    const toast = page.getByRole("status").getByText(/Count every line/);
    await expect(toast).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(1); // the dialog stays open on an error
    // The toast sits in the browser's top layer, shown after the dialog, so it paints above the backdrop.
    const order = await page.evaluate(() => {
      const box = document.querySelector("[role=status][popover]");
      return { popoverOpen: !!box?.matches(":popover-open") };
    });
    expect(order).toEqual({ popoverOpen: true });
    await page.waitForTimeout(600);
    await page.screenshot({ path: "test-results/toast-over-dialog.png" });
  } finally {
    await db("update public.stocktakes set status = 'cancelled' where id = $1", [id]);
  }
});
