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

  // Weeks, months and years: the preview follows the period picker, and the file covers the whole range.
  await page.getByTestId("report-period").selectOption("month");
  await expect(page).toHaveURL(/period=month/);
  await expect(page.getByRole("heading", { name: /Report preview · .+ – / })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stock check" })).toBeVisible();
  for (const [period, re] of [["week", /2026-12-14-to-2026-12-20/], ["month", /2026-12-01-to-2026-12-31/], ["year", /2026-01-01-to-2026-12-31/]] as const) {
    const r = await page.request.get(`/settings/daily-report/download?period=${period}&date=2026-12-19`);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-disposition"]).toMatch(re);
    expect(await r.text()).toContain("PharmAxis · Report");
  }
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
  // The preview lists each product sold with its total and payment; no counts, no cash sessions, and
  // sections that are empty today are left out.
  await expect(page.getByRole("heading", { name: "Products sold", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Payments", exact: true })).toBeVisible();
  for (const t of [/^Top products/, /Cash sessions/, /^Products sold \(/]) await expect(page.getByRole("heading", { name: t })).toHaveCount(0);
  await expect(page.getByText(/products sold, |product\(s\) ·|transaction\(s\)/)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("owner adds up to 2 phone numbers for the SMS summary and sees the message preview", async ({ page }) => {
  const errors = collectErrors(page);
  await db("update public.organisation_settings s set daily_report_sms_phones = '{}' from public.organisations o where o.id = s.org_id and o.name like 'DEMO%'");
  await login(page, OWNER);
  await page.goto("/settings/daily-report");
  await expect(page.getByTestId("sms-preview")).toHaveText(/^PharmAxis .+: Total Sales UGX\. [\d,]+, Gross profit: UGX\. -?[\d,]+\. Low stock \d+, expiring \d+\.$/);
  await expect(page.getByText(/characters · 1 SMS/)).toBeVisible();

  await page.getByLabel("Phone number 1").fill("12345");
  await page.getByRole("button", { name: "Save phone numbers" }).click();
  await expect(page.getByText("Enter a valid Ugandan phone number").first()).toBeVisible();
  await expect(page.getByLabel("Phone number 1")).toHaveValue("12345");

  await page.getByLabel("Phone number 1").fill("0772 000 111");
  await page.getByLabel("Phone number 2 (optional)").fill("0701 000 222");
  await page.getByRole("button", { name: "Save phone numbers" }).click();
  await expect(page.getByText("SMS summary will go to 2 numbers").first()).toBeVisible();
  const [row] = await db<{ p: string[] }>("select s.daily_report_sms_phones p from public.organisation_settings s join public.organisations o on o.id = s.org_id where o.name like 'DEMO%' limit 1");
  expect(row?.p).toEqual(["+256772000111", "+256701000222"]);

  await page.getByRole("button", { name: "Stop SMS summary" }).click();
  await expect(page.getByText("SMS summary turned off").first()).toBeVisible();
  expect(errors).toEqual([]);
});
