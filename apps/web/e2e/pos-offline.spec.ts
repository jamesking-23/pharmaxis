import { expect, test } from "@playwright/test";
import { collectErrors, db, login, OWNER } from "./helpers";

const search = "input[aria-label='Search products or scan a barcode']";

test("POS: online sale, offline sale, terminal restart while offline, then sync (scenario 15)", async ({ page, context }) => {
  const errors = collectErrors(page);
  await login(page, OWNER);
  await page.goto("/pos");
  await expect(page.locator("text=Paracetamol 500mg tablets").first()).toBeVisible();
  // Let the service worker install and take control, then load once more so /pos is cached.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator("text=Paracetamol 500mg tablets").first()).toBeVisible();

  // Register this terminal for offline selling if needed.
  await page.click("button[title='Synchronisation status']");
  const register = page.locator("button:has-text('Register')");
  if (await register.isVisible()) {
    await page.fill("input[aria-label='Terminal name']", `E2E Till ${Date.now() % 1000}`);
    await register.click();
    await expect(page.locator("text=offline allocation")).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page.locator(search)).toBeEnabled();

  // Online sale by barcode
  await page.fill(search, "6009880000066");
  await page.keyboard.press("Enter");
  await expect(page.locator("aside").getByText("Oral rehydration salts sachet")).toBeVisible();
  await page.keyboard.press("F9");
  await page.click("button:has-text('Complete sale')");
  await expect(page.getByRole("heading", { name: "Sale completed" })).toBeVisible();
  await page.keyboard.press("Enter");

  // Lose connectivity, sell, and "restart" the terminal before it can sync.
  await context.setOffline(true);
  await page.fill(search, "soap");
  await page.keyboard.press("Enter");
  await expect(page.locator("aside").getByText("Antiseptic soap 100g")).toBeVisible();
  await page.keyboard.press("F9");
  await page.click("button:has-text('Complete sale')");
  await expect(page.getByRole("heading", { name: "Sale saved offline" })).toBeVisible();
  const receipt = (await page.locator("#print-receipt").innerText()).match(/Receipt: (\S+)/)![1]!;
  await page.keyboard.press("Enter");
  await page.reload(); // served by the service worker; state comes from IndexedDB
  await expect(page.locator("text=Offline").first()).toBeVisible();
  await expect(page.locator("text=1 pending")).toBeVisible();
  expect(await db("select 1 from public.sales where sale_number = $1", [receipt])).toHaveLength(0);

  // Connectivity returns: the queued sale syncs exactly once.
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator("text=1 pending")).toHaveCount(0, { timeout: 30_000 });
  const rows = await db<{ origin: string }>("select origin from public.sales where sale_number = $1", [receipt]);
  expect(rows).toEqual([{ origin: "offline" }]);
  expect(errors.filter((e) => !/Failed to fetch|NetworkError|network|timeout/i.test(e))).toEqual([]);
});

test("POS: interrupted sale is recovered after a reload", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/pos");
  await expect(page.locator(search)).toBeEnabled();
  await page.fill(search, "ibuprofen");
  await page.keyboard.press("Enter");
  await expect(page.locator("aside").getByText("Ibuprofen 400mg tablets")).toBeVisible();
  await page.reload();
  await expect(page.locator("aside").getByText("Ibuprofen 400mg tablets")).toBeVisible();
  await expect(page.locator("text=Recovered the sale")).toBeVisible();
  // Hold it, then clear.
  await page.keyboard.press("F8");
  await expect(page.locator("text=Sale held")).toBeVisible();
});

test("POS: prescription-only product cannot be sold without a verified prescription", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/pos");
  await expect(page.locator(search)).toBeEnabled();
  await page.fill(search, "amoxicillin");
  await page.keyboard.press("Enter");
  await expect(page.locator("text=Prescription required: Amoxicillin")).toBeVisible();
  await expect(page.locator("text=No verified prescription found")).toBeVisible();
});

test("POS: one scan adds one item even when the scanner sends Enter twice", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/pos");
  const input = page.locator(search);
  await expect(input).toBeEnabled();
  await input.fill("6009880000066");
  // Scanners often end a code with CR + LF: two Enter key presses in quick succession.
  await input.press("Enter");
  await input.press("Enter");
  await expect(page.locator("aside").getByText("Oral rehydration salts sachet")).toBeVisible();
  await expect(page.locator("aside input[aria-label='Quantity']").first()).toHaveValue("1");
});
