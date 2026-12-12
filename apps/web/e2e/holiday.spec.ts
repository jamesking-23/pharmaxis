import { expect, test } from "@playwright/test";
import { login, OWNER } from "./helpers";

const bell = "[data-tour='alerts'] > button";
const banner = "[data-holiday-banner]";

test("festive theme: Christmas by default, switched off and back on from the notifications menu", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-12T10:00:00"));
  await login(page, OWNER);
  await page.goto("/dashboard");
  await expect(page.locator(banner)).toContainText("Merry Christmas");
  await expect(page.locator("html")).toHaveAttribute("data-holiday", "christmas");
  // The chosen Christmas design, with ornaments on the KPI cards, a garland and a hat on the title.
  await expect(page.locator(banner)).toHaveAttribute("data-sample", "10");
  const ornament = page.locator(".stat-card .festive-orn").first();
  await expect(ornament).toBeVisible();
  expect(await ornament.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain("data:image/svg+xml");
  expect(await page.locator("main").evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toContain("data:image/svg+xml");
  expect(await page.locator("[data-page-title]").evaluate((el) => getComputedStyle(el, "::before").backgroundImage)).toContain("data:image/svg+xml");

  await page.click(bell);
  const toggle = page.getByRole("switch", { name: "Festive theme" });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expect(page.locator(banner)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-holiday", /.*/);
  expect(await page.locator(".holiday-only:visible").count()).toBe(0);
  await expect(page.locator(".stat-card .festive-orn").first()).toBeHidden();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator(banner)).toHaveCount(0);
  await page.click(bell);
  await page.getByRole("switch", { name: "Festive theme" }).click();
  await expect(page.locator(banner)).toBeVisible();
  await page.getByRole("button", { name: "Turn off the festive theme" }).click();
  await expect(page.locator(banner)).toHaveCount(0);
});

test("festive schedule: pre-New Year from 26 Dec, fireworks on 1 Jan, default UI and no toggle from 3 Jan", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-26T00:05:00"));
  await login(page, OWNER);
  await page.goto("/dashboard");
  await expect(page.locator(banner)).toContainText("Wish you a Happy New Year");
  await expect(page.locator("html")).toHaveAttribute("data-holiday", "prenewyear");

  await page.clock.setFixedTime(new Date("2027-01-01T00:05:00"));
  await page.reload();
  await expect(page.locator(banner)).toContainText("Welcome to the New Year 2027");
  await expect(page.locator("canvas[data-fireworks]")).toBeAttached();
  // Fireworks play once per day when the platform opens, not on every page.
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0, { timeout: 15_000 });
  await page.reload();
  await expect(page.locator(banner)).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator("canvas[data-fireworks]")).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2027-01-03T00:00:30"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.locator(banner)).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-holiday", /.*/);
  await page.click(bell);
  await expect(page.getByRole("switch")).toHaveCount(0);
});

test("festive preview: switch between the 10 samples and 3 phases on the real dashboard", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-12T10:00:00"));
  await login(page, OWNER);
  await page.goto("/dashboard?festive-preview=1");
  const bar = page.getByRole("region", { name: "Festive design preview" });
  await expect(bar).toBeVisible();
  await expect(page.locator(banner)).toHaveAttribute("data-sample", "10");
  for (const n of [4, 1]) {
    await bar.getByRole("button", { name: new RegExp(`^Sample ${n}:`) }).click();
    await expect(page.locator(banner)).toHaveAttribute("data-sample", String(n));
  }
  await bar.getByRole("button", { name: "Pre-New Year" }).click();
  await expect(page.locator(banner)).toContainText("Wish you a Happy New Year");
  await bar.getByRole("button", { name: "New Year Fireworks" }).click();
  await expect(page.locator(banner)).toContainText("Welcome to the New Year");
  await expect(page.locator("canvas[data-fireworks]")).toBeAttached();
  // Preview follows navigation within the tab, then exits cleanly.
  await page.goto("/inventory");
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Exit preview" }).click();
  await expect(bar).toHaveCount(0);
  await page.goto("/dashboard");
  await expect(page.locator(banner)).toContainText("Merry Christmas");
  await expect(page.locator(banner)).toHaveAttribute("data-sample", "10");
});
