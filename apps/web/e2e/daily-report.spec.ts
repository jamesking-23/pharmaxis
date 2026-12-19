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

test("owner downloads the daily report for any day without waiting for the email", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/settings/daily-report");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^pharmaxis-daily-report-.+-\d{4}-\d{2}-\d{2}\.html$/);
  const html = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8"));
  expect(html).toContain("PharmAxis · Daily report");
  expect(html).toContain("Gross profit");

  // Another day: the preview and the file follow the chosen date; the printable view opens in the browser.
  const res = await page.request.get("/settings/daily-report/download?date=2026-12-01&view=1");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toMatch(/^inline;.*2026-12-01\.html"$/);
  expect(await res.text()).toContain("<title>");
  expect((await page.request.get("/settings/daily-report/download?date=nonsense")).status()).toBe(400);
  expect(errors).toEqual([]);
});

test("owner can send today's report so far or yesterday's full report", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/settings/daily-report");
  const button = page.getByTestId("send-report-now");
  await expect(button).toBeVisible();
  await expect(button).toHaveText(/Send today so far/);
  await expect(page.getByTestId("send-report-yesterday")).toHaveText(/Send yesterday.s report/);
  await expect(page.getByText("Want to see it now?")).toBeVisible();
  // The preview counts products sold and lists every receipt; there is no top-products list.
  for (const t of ["Products sold", "Products sold by staff", "Refunds", "Expenses", "Goods received"]) await expect(page.getByRole("heading", { name: new RegExp(`^${t}( \\(|$)`) })).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Top products/ })).toHaveCount(0);
  // Counts are products, not sales.
  await expect(page.getByText(/transaction\(s\)|All sales/)).toHaveCount(0);
  expect(errors).toEqual([]);
});
