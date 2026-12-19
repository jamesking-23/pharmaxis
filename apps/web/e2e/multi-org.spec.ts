import { expect, test } from "@playwright/test";
import { collectErrors, db, expectHealthy, login, OWNER } from "./helpers";

const DEMO_ORG = "select id from public.organisations where name like 'DEMO%' limit 1";

test.afterEach(async () => {
  // Never leave the demo owner inside the new pharmacy, even if the test fails.
  await db(`update public.profiles set default_org_id = (${DEMO_ORG}) where email = $1`, [OWNER]);
  // Leave the test pharmacy so repeated runs never hit the five-pharmacies-per-owner limit.
  await db(
    `delete from public.memberships m using public.organisations o
      where o.id = m.org_id and o.name like 'E2E Second Pharmacy%' and m.user_id = (select id from public.profiles where email = $1)`,
    [OWNER],
  );
});

test("an owner creates a second pharmacy with the same account and switches between them", async ({ page }) => {
  const errors = collectErrors(page);
  const name = `E2E Second Pharmacy ${Date.now()}`;
  await login(page, OWNER);

  // Switcher is visible even with a single pharmacy and offers "Create another pharmacy".
  await page.getByTitle("Switch pharmacy").click();
  await expect(page.getByText("Your pharmacies")).toBeVisible();
  await page.getByRole("menuitem", { name: "Create another pharmacy" }).click();
  await expect(page.getByRole("heading", { name: "Create another pharmacy" })).toBeVisible();

  await page.fill("input[name=name]", name);
  await page.fill("input[name=branchName]", "Entebbe Road");
  await page.fill("input[name=branchCode]", `E${String(Date.now()).slice(-4)}`);
  await page.click("button[type=submit]");
  await page.waitForURL(/\/onboarding$/);
  await expect(page.getByText(name).first()).toBeVisible();

  // The new pharmacy is empty: no demo products leak across organisations.
  const leaked = await db<{ n: string }>("select count(*)::text as n from public.products p join public.organisations o on o.id = p.org_id where o.name = $1", [name]);
  expect(leaked[0]!.n).toBe("0");

  // Each setup step opens its page instead of bouncing back to the checklist.
  const steps: [string, RegExp][] = [["Complete business details", /\/settings$/], ["Add your products", /\/inventory\/import$/], ["Invite your staff", /\/staff$/]];
  for (const [title, url] of steps) {
    await page.locator("li", { hasText: title }).getByRole("link", { name: /Start/ }).click();
    await page.waitForURL(url);
    await expect(page).toHaveURL(url);
    await page.goto("/onboarding");
  }
  // The dashboard still returns an owner to the checklist until setup is finished.
  await page.goto("/dashboard");
  await page.waitForURL(/\/onboarding$/);

  // While the new pharmacy is still being set up, the user can switch back from the setup screen.
  await page.getByRole("navigation", { name: "Your other pharmacies" }).getByRole("button", { name: /Kampala Demo Pharmacy/ }).click();
  await page.waitForURL(/\/dashboard$/);
  // ...and later via the top-bar switcher, which now lists both.
  await page.getByTitle("Switch pharmacy").click();
  await expect(page.getByRole("menuitemradio", { name: new RegExp(name) })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.goto("/inventory");
  await expect(page.getByText("Paracetamol 500mg tablets").first()).toBeVisible();

  // The account page lists both pharmacies with the owner role.
  await page.goto("/account");
  await expect(page.locator("#pharmacies").getByText(name)).toBeVisible();
  await expect(page.locator("#pharmacies").getByText("Current")).toBeVisible();

  // An owner renames and edits a pharmacy from My account.
  const renamed = `${name} Renamed`;
  await page.locator("#pharmacies li", { hasText: name }).getByRole("button", { name: "Edit" }).click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("textbox", { name: "Pharmacy name" }).fill(renamed);
  await dialog.locator("input[name=address]").fill("Plot 7, Entebbe Road");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator("#pharmacies").getByText(renamed)).toBeVisible();
  const edited = await db<{ address: string }>("select address from public.organisations where name = $1", [renamed]);
  expect(edited).toEqual([{ address: "Plot 7, Entebbe Road" }]);
  // Owners can change their sign-in email (a confirmation link finishes the change).
  await expect(page.locator("#email").getByRole("button", { name: "Change email" })).toBeVisible();

  // Only one authentication account exists for this email.
  const users = await db<{ n: string }>("select count(*)::text as n from auth.users where email = $1", [OWNER]);
  expect(users[0]!.n).toBe("1");
  await expectHealthy(page);
  expect(errors).toEqual([]);
});
