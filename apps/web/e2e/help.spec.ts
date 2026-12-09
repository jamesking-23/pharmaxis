import { expect, test } from "@playwright/test";
import { CASHIER, OWNER, collectErrors, db, expectHealthy, login } from "./helpers";

test.describe("Help & Support", () => {
  test("home search tolerates typos and other wordings, and opens an article", async ({ page }) => {
    const errors = collectErrors(page);
    await login(page, OWNER);
    await page.goto("/help");
    await expect(page.getByRole("heading", { name: "How can we help you?" })).toBeVisible();
    const search = page.getByRole("combobox").first();
    await search.fill("purchse ordr");
    await expect(page.getByRole("listbox")).toContainText(/purchase order/i);
    await search.fill("customer wants money back");
    await expect(page.getByRole("listbox")).toContainText(/refund/i);
    await search.fill("xqzvbn");
    await expect(page.getByText(/No help found|Nothing found|No results/i).first()).toBeVisible();
    await search.fill("receive goods");
    await page.getByRole("listbox").getByRole("option").first().click();
    await expect(page).toHaveURL(/\/help\/(article|purchasing)/);
    await expectHealthy(page);
    // Article pages show manual screenshots that actually load.
    await page.goto("/help/article/" + (await firstSlug("7.5")));
    const img = page.locator("article img, main img").first();
    await expect(img).toBeVisible();
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { timeout: 15000 }).toBe(true);
    await expect(page.getByText("Was this article helpful?")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("module pages, troubleshooting, contact and the manual PDF", async ({ page }) => {
    await login(page, OWNER);
    await page.goto("/help/inventory");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Inventory/);
    await page.goto("/help/troubleshooting");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/help/contact");
    await expect(page.getByText(/Report a problem/i).first()).toBeVisible();
    const pdf = await page.request.get("/help/PharmAxis-User-Manual.pdf");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("pdf");
  });

  test("the ? button opens help for the page you are on", async ({ page }) => {
    await login(page, OWNER);
    await page.goto("/inventory");
    await page.getByRole("button", { name: "Help for this page" }).click();
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("heading", { name: /Help with Inventory/ })).toBeVisible();
    await expect(panel.getByText("On this topic")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    // Keyboard shortcut
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("?");
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("guided tour steps through the real screen and never acts", async ({ page }) => {
    await login(page, OWNER);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard?tour=web-find-your-way");
    const card = page.getByRole("dialog");
    await expect(card.getByRole("heading", { name: "Welcome to PharmAxis" })).toBeVisible();
    const titles = ["Main menu", "Pharmacy", "Branch", "Search everything", "Notifications", "Help on every page"];
    for (const t of titles) {
      await page.getByTestId("tour-next").click();
      await expect(card.getByRole("heading", { name: t })).toBeVisible();
      await expect(card.getByText(/isn’t on your screen/)).toHaveCount(0);
    }
    // Back works, and clicks on the page underneath are blocked.
    await card.getByRole("button", { name: "Back" }).click();
    await expect(card.getByRole("heading", { name: "Notifications" })).toBeVisible();
    await page.mouse.click(700, 450);
    await expect(page).toHaveURL(/tour=web-find-your-way/);
    await page.keyboard.press("Escape");
    await expect(page).not.toHaveURL(/tour=/);
    await expect(page.locator("[data-tour-runner]")).toHaveCount(0);
  });

  test("every web tour finds its targets", async ({ page }) => {
    await login(page, OWNER);
    await page.setViewportSize({ width: 1440, height: 900 });
    const tours = ["web-make-a-sale", "web-create-purchase-order", "web-receive-goods", "web-add-product", "web-add-staff", "web-report-problem"];
    for (const id of tours) {
      const route = { "web-make-a-sale": "/pos", "web-create-purchase-order": "/purchasing/orders/new", "web-receive-goods": "/purchasing/receipts/new", "web-add-product": "/inventory/products/new", "web-add-staff": "/staff", "web-report-problem": "/help/report" }[id]!;
      await page.goto(`${route}?tour=${id}`);
      const card = page.getByRole("dialog");
      await expect(card).toBeVisible({ timeout: 15000 });
      const missing: string[] = [];
      for (let i = 0; i < 20; i++) {
        const title = await card.locator("#tour-step-title").textContent();
        await page.waitForTimeout(150);
        if (await card.getByText(/isn’t on your screen/).count()) missing.push(title ?? "?");
        const next = page.getByTestId("tour-next");
        if ((await next.textContent())?.includes("Done")) { await next.click(); break; }
        await next.click();
      }
      // The POS session control is only shown to staff who manage cash sessions; the owner can.
      expect(missing, `${id} targets not found`).toEqual([]);
      await expect(page.locator("[data-tour-runner]")).toHaveCount(0);
    }
  });

  test("report a problem: consent, reference, and it appears in My requests", async ({ page }) => {
    await login(page, CASHIER);
    await page.goto("/help/report?from=/inventory/products/123e4567-e89b-12d3-a456-426614174000");
    await page.getByText("Something is not working").first().click();
    const subject = `E2E help report ${Date.now()}`;
    await page.locator("[data-field='Short title'] input").fill(subject);
    await page.locator("textarea").first().fill("The page shows an error after I press save with password=hunter2 and pin 1234.");
    await page.getByRole("button", { name: "Next: review" }).click();
    // Diagnostics are visible and sanitised before sending.
    const diag = page.getByRole("table", { name: "Technical details that will be sent" });
    await expect(diag).toContainText("/inventory/products/:id");
    await expect(diag).not.toContainText("123e4567");
    const send = page.getByRole("button", { name: "Send report" });
    await expect(send).toBeDisabled();
    await page.getByTestId("support-consent").check();
    await send.click();
    const ref = page.getByTestId("support-reference");
    await expect(ref).toHaveText(/^PX-\d{6}-[0-9A-F]{5}$/);
    const reference = (await ref.textContent())!;
    const [row] = await db<{ diagnostics: Record<string, unknown>; description: string }>("select diagnostics, description from support_tickets where reference = $1", [reference]);
    expect(JSON.stringify(row!.diagnostics)).not.toMatch(/123e4567|hunter2|access_token|refresh_token/);
    await page.goto("/help/requests");
    await expect(page.getByText(subject)).toBeVisible();
    await page.getByText(subject).click();
    await expect(page.getByText(reference)).toBeVisible();
  });

  test("support console and editor are not available to pharmacy staff", async ({ page }) => {
    await login(page, OWNER);
    for (const url of ["/help/admin", "/help/admin/articles/new"]) {
      // The (app) loading state streams first, so the 404 arrives in the page rather than as the status code.
      await page.goto(url);
      await expect(page.getByText("This page could not be found.")).toBeVisible();
      await expect(page.getByText("Support console")).toHaveCount(0);
    }
    await page.goto("/help");
    await expect(page.getByRole("link", { name: "Support console" })).toHaveCount(0);
  });

  test("PharmAxis support staff: console, reply, status and article editing", async ({ page }) => {
    const MANAGER = "manager@demo.pharmaxis.local";
    const [u] = await db<{ id: string }>("select id from auth.users where email = $1", [MANAGER]);
    const [t] = await db<{ id: string; reference: string; subject: string }>("select id, reference, subject from support_tickets order by created_at desc limit 1");
    test.skip(!u || !t, "needs the demo manager and a submitted report");
    await db("insert into platform_staff(user_id, role) values ($1, 'admin') on conflict (user_id) do update set role = 'admin'", [u!.id]);
    try {
      await login(page, MANAGER);
      await page.goto("/help/admin");
      await expect(page.getByRole("heading", { name: "Support console" })).toBeVisible();
      await expect(page.getByText(t!.subject)).toBeVisible();
      await page.getByText(t!.subject).click();
      await expect(page.getByText(t!.reference)).toBeVisible();
      const reply = `Thanks, we are looking into it (${Date.now()}).`;
      await page.locator("textarea").last().fill(reply);
      await page.getByRole("button", { name: "Send message" }).click();
      await expect(page.getByText(reply)).toBeVisible();
      await expect(page.getByText("PharmAxis Support").first()).toBeVisible();
      // Content: mark a manual article outdated, see the banner, then restore it.
      const { MANUAL_ARTICLES } = await import("@pharmaxis/core/help-center");
      const art = MANUAL_ARTICLES.find((a) => a.manual === "6.7")!;
      await page.goto(`/help/admin/articles/${art.slug}`);
      await page.getByText("Marked outdated").click();
      await page.locator("#h-note").fill("Screens changed in this release.");
      await page.getByRole("button", { name: "Save changes" }).click();
      await page.waitForURL(/tab=content/);
      await page.goto(`/help/article/${art.slug}`);
      await expect(page.getByText("Screens changed in this release.")).toBeVisible();
      await page.goto(`/help/admin/articles/${art.slug}`);
      await page.getByText("Published", { exact: true }).click();
      await page.getByRole("button", { name: "Save changes" }).click();
      await page.waitForURL(/tab=content/);
      await page.goto("/help/admin?tab=feedback");
      await expect(page.getByText("Ratings by article")).toBeVisible();
    } finally {
      await db("delete from platform_staff where user_id = $1", [u!.id]);
    }
    // The reporter sees the reply, signed as PharmAxis Support.
    await page.context().clearCookies();
    await login(page, CASHIER);
    await page.goto("/help/requests");
    await page.getByText(t!.subject).click();
    await expect(page.getByText("PharmAxis Support").first()).toBeVisible();
  });

  test("help works on a phone-sized screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, OWNER);
    await page.goto("/help");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Help for this page" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });
});

async function firstSlug(section: string) {
  const { MANUAL_ARTICLES } = await import("@pharmaxis/core/help-center");
  return MANUAL_ARTICLES.find((a) => a.manual === section)!.slug;
}
