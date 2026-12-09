import path from "node:path";
import { expect, test } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

test("a user uploads and removes their profile photo; it appears in the top bar and staff list", async ({ page }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/account");
  // The input gets data-ready once the uploader has hydrated (before that it has no change handler).
  const file = page.locator("input[type=file][data-ready=true]");
  await expect(file).toBeAttached({ timeout: 30000 });
  await file.setInputFiles(path.join(__dirname, "../public/icon-512.png"));
  const toast = page.locator("div.fixed[role=status] p.font-semibold").first(); // first toast: "Photo updated" or the error
  await expect(toast).toBeVisible({ timeout: 30000 });
  expect(await toast.textContent(), "upload result").toBe("Photo updated");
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
