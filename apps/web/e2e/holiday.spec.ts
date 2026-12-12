import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

const bell = "[data-tour='alerts'] > button";

test("holiday theme: on by default in season, switched off and back on from the notifications menu", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-12T10:00:00"));
  await login(page, OWNER);
  await page.goto("/dashboard");
  const banner = page.locator("[data-holiday-banner]");
  await expect(banner).toContainText("Season's greetings");
  await expect(page.locator("html")).toHaveAttribute("data-holiday", "christmas");

  await page.click(bell);
  const toggle = page.getByRole("switch", { name: "Christmas theme" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(banner).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-holiday", /.*/);
  // No leftover festive accents anywhere on the page.
  expect(await page.locator(".holiday-only:visible").count()).toBe(0);

  // The choice is remembered on this browser.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(banner).toHaveCount(0);
  await page.click(bell);
  await page.getByRole("switch", { name: "Christmas theme" }).click();
  await expect(banner).toBeVisible();

  // The banner's close button is an opt-out too.
  await page.getByRole("button", { name: "Turn off the holiday theme" }).click();
  await expect(banner).toHaveCount(0);
});

test("holiday theme: New Year greeting after Boxing Day, and nothing festive out of season", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-30T10:00:00"));
  await login(page, OWNER);
  await page.goto("/dashboard");
  await expect(page.locator("[data-holiday-banner]")).toContainText("Happy New Year");
  await expect(page.locator("[data-holiday-banner]")).toContainText("2027");

  await page.clock.setFixedTime(new Date("2026-07-15T10:00:00"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator("[data-holiday-banner]")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-holiday", /.*/);
  await page.click(bell);
  await expect(page.getByRole("switch")).toHaveCount(0);
});
