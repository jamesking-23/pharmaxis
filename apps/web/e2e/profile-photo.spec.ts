import path from "node:path";
import { expect, test } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

test("a user uploads and removes their profile photo; it appears in the top bar and staff list", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/account");
  // Until the page has hydrated the file input has no change handler; retry until the uploader responds.
  await expect(async () => {
    await page.setInputFiles("input[type=file]", path.join(__dirname, "../public/icon-512.png"));
    await expect(page.getByText("Photo updated").first()).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 30000 });
  const [row] = await db<{ avatar_path: string | null }>("select avatar_path from public.profiles where email = $1", [OWNER]);
  expect(row!.avatar_path).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/);

  // Signed photo is rendered in the account menu and on the staff page.
  await page.reload();
  await expect(page.locator("[aria-label='Account menu'] img")).toHaveAttribute("src", /avatars/);
  await page.goto("/staff");
  await expect(page.locator("table img[src*='avatars']").first()).toBeVisible();

  await page.goto("/account");
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Photo removed").first()).toBeVisible();
  const [after] = await db<{ avatar_path: string | null }>("select avatar_path from public.profiles where email = $1", [OWNER]);
  expect(after!.avatar_path).toBeNull();
  expect(errors).toEqual([]);
});
