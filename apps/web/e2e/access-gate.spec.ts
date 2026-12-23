import { expect, test } from "@playwright/test";
import { db, login, OWNER } from "./helpers";

const DEMO = "(select id from public.organisations where name like 'DEMO%' order by created_at limit 1)";
let saved: { access_status: string; trial_ends_at: string | null; paid_until: string | null } | undefined;

test.beforeEach(async () => {
  [saved] = await db(`select access_status, trial_ends_at, paid_until from public.organisations where id = ${DEMO}`);
});

test.afterEach(async () => {
  await db(`update public.organisations set access_status = $1, trial_ends_at = $2, paid_until = $3 where id = ${DEMO}`, [
    saved!.access_status,
    saved!.trial_ends_at,
    saved!.paid_until,
  ]);
  await db("update public.platform_settings set payment_instructions = null");
});

test("a pharmacy whose trial has ended sees why, can still read reports, and the till is closed", async ({ page }) => {
  await db(`update public.organisations set access_status = 'trial', trial_ends_at = now() - interval '2 days' where id = ${DEMO}`);
  await db("update public.platform_settings set payment_instructions = 'MTN MoMo 0770 000000, name PharmAxis'");
  await login(page, OWNER);
  const banner = page.getByTestId("access-banner");
  await expect(banner).toContainText("Your free trial has ended");
  await expect(banner).toContainText("MTN MoMo 0770 000000");

  await page.goto("/reports");
  await expect(page.getByTestId("access-banner")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/pos");
  await expect(page.getByTestId("pos-blocked")).toContainText("Your free trial has ended");
});

test("a trial is always marked, counts down in its last week; a paid pharmacy shows nothing", async ({ page }) => {
  await db(`update public.organisations set access_status = 'trial', trial_ends_at = now() + interval '12 days' - interval '1 hour' where id = ${DEMO}`);
  await login(page, OWNER);
  await expect(page.getByTestId("access-banner")).toContainText("Free trial: 12 days left");
  await expect(page.getByTestId("access-banner")).toContainText("Your free trial ends on");

  await db(`update public.organisations set access_status = 'trial', trial_ends_at = now() + interval '3 days' - interval '1 hour' where id = ${DEMO}`);
  await page.reload();
  await expect(page.getByTestId("access-banner")).toContainText("Free trial: 3 days left");

  await db(`update public.organisations set access_status = 'active', paid_until = null where id = ${DEMO}`);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.getByTestId("access-banner")).toHaveCount(0);
});
