import { expect, test } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

test("owner sets business hours, turns on the daily report and previews today's figures", async ({ page }) => {
  const errors = collectErrors(page);
  // Start from "off, no recipients" so the test does not depend on earlier runs.
  await db("update public.organisation_settings s set daily_report_enabled = false, daily_report_recipients = '{}' from public.organisations o where o.id = s.org_id and o.name like 'DEMO%'");
  await login(page, OWNER);
  await page.goto("/settings");
  await page.getByRole("link", { name: "Hours & daily report" }).click();
  await expect(page.getByRole("heading", { name: "Business hours & daily report" })).toBeVisible();

  await page.getByLabel("Monday opens").fill("08:00");
  await page.getByLabel("Monday closes").fill("21:00");
  await page.getByRole("button", { name: "Copy Monday to weekdays" }).click();
  await expect(page.getByLabel("Friday closes")).toHaveValue("21:00");
  await page.getByRole("button", { name: "Save hours" }).click();
  await expect(page.getByText("Business hours saved").first()).toBeVisible();

  // Turning it on without recipients is refused, and nothing typed is lost.
  await page.getByRole("checkbox", { name: /^Send the end-of-day report automatically/ }).check();
  await page.getByRole("button", { name: "Save report settings" }).click();
  await expect(page.getByText("Add at least one recipient").first()).toBeVisible();
  await page.getByPlaceholder("owner@pharmacy.ug, manager@pharmacy.ug").fill("Owner@Demo.Example, owner@demo.example");
  await page.getByRole("button", { name: "Save report settings" }).click();
  await expect(page.getByText("Daily report turned on").first()).toBeVisible();

  const [s] = await db<{ daily_report_enabled: boolean; daily_report_recipients: string[] }>(
    "select daily_report_enabled, daily_report_recipients from public.organisation_settings s join public.organisations o on o.id = s.org_id where o.name like 'DEMO%'",
  );
  expect(s).toEqual({ daily_report_enabled: true, daily_report_recipients: ["owner@demo.example"] });
  const hours = await db<{ n: string }>("select count(*)::text as n from public.branch_hours h join public.organisations o on o.id = h.org_id where o.name like 'DEMO%' and not h.is_closed and h.closes_at = '21:00'");
  expect(Number(hours[0]!.n)).toBeGreaterThanOrEqual(5);

  await expect(page.getByRole("heading", { name: /Report preview/ })).toBeVisible();
  await expect(page.getByText("Gross profit").first()).toBeVisible();
  expect(errors).toEqual([]);
});
