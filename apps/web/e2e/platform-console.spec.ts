import { expect, test } from "@playwright/test";
import { CASHIER, db, login, OWNER } from "./helpers";

const DEMO = "(select id from public.organisations where name like 'DEMO%' order by created_at limit 1)";
const OWNER_ID = `(select id from auth.users where email = '${OWNER}')`;
let saved: { access_status: string; trial_ends_at: string | null; paid_until: string | null; suspended_from: string | null; suspended_reason: string | null } | undefined;
let wasAdmin: { role: string } | undefined;

test.beforeEach(async () => {
  [saved] = await db(`select access_status, trial_ends_at, paid_until, suspended_from, suspended_reason from public.organisations where id = ${DEMO}`);
  [wasAdmin] = await db(`select role from public.platform_staff where user_id = ${OWNER_ID}`);
  await db(`insert into public.platform_staff (user_id, role) values (${OWNER_ID}, 'admin') on conflict (user_id) do update set role = 'admin'`);
});

test.afterEach(async () => {
  await db(
    `update public.organisations set access_status = $1, trial_ends_at = $2, paid_until = $3, suspended_from = $4, suspended_reason = $5 where id = ${DEMO}`,
    [saved!.access_status, saved!.trial_ends_at, saved!.paid_until, saved!.suspended_from, saved!.suspended_reason],
  );
  if (wasAdmin) await db(`update public.platform_staff set role = $1 where user_id = ${OWNER_ID}`, [wasAdmin.role]);
  else await db(`delete from public.platform_staff where user_id = ${OWNER_ID}`);
});

test("the PharmAxis admin grants access, puts a pharmacy on hold and lifts it", async ({ page }) => {
  await db(`update public.organisations set access_status = 'trial', trial_ends_at = now() - interval '1 day' where id = ${DEMO}`);
  await login(page, OWNER);
  await page.goto("/platform");
  await expect(page.getByRole("heading", { name: "Pharmacies" })).toBeVisible();
  await page.getByRole("link", { name: "Pending payment" }).first().click();
  await page.getByRole("link", { name: /^DEMO/ }).first().click();
  await expect(page.getByText("Pending payment").first()).toBeVisible();

  await page.getByTestId("grant-access").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("How long").selectOption("3m");
  await dialog.getByLabel(/Amount received/).fill("150000");
  await dialog.getByLabel("Payment reference").fill("MM-E2E-1");
  await dialog.getByRole("button", { name: "Grant access" }).click();
  await expect(page.getByText("Access granted").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "MM-E2E-1" })).toBeVisible();
  await expect(page.getByText("Active").first()).toBeVisible();

  await page.getByRole("button", { name: "Put on hold" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Payment reversed");
  await page.getByRole("dialog").getByRole("button", { name: "Put on hold" }).click();
  await expect(page.getByText("Payment reversed").first()).toBeVisible();
  await expect(page.getByText("On hold").first()).toBeVisible();

  await page.getByRole("button", { name: "Lift hold" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Lift hold" }).click();
  await expect(page.getByText("Hold lifted").first()).toBeVisible();

  await page.goto("/platform/settings");
  await expect(page.getByLabel(/Free trial for new pharmacies/)).toHaveValue("14");
});

test("the console does not exist for anyone else", async ({ page }) => {
  await login(page, CASHIER);
  const res = await page.goto("/platform");
  expect(res?.status()).toBe(404);
});
